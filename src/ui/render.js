// Отрисовка поля на canvas. Читает GameState, ничего в нём не меняет.
// Сетка: 7 колонок (L3 L2 L1 T R1 R2 R3) × 13 рядов (12 рядов ствола + корень).

import { SIZE, PALETTE, SPRITES } from './sprites.js';
import * as B from '../engine/board.js';
import { LIVING, seasonOf, weatherShown } from '../engine/cards.js';
import { drawAmbience } from './ambience.js';
import { artSprite, sceneCanvas, clearArtCache, idleFrame, hasArt, A as ART_SIZE } from './art.js';
import './art-birds.js';
import './art-beasts.js';
import './art-icons.js';
import './art-boss.js';

export const COLS = 7;
export const ROWS = 13;
export const GROUND = ROWS - 1; // ряд земли; над ним 12 клеток ствола
// Под землёй — полоса в полклетки: те, кто сидит у нижней клетки ствола, в ряд (решение 03.12.2026).
export const stripH = (C) => C / 2;
export const boardH = (C) => ROWS * C + stripH(C);
export const SEASON_ICON = { spring: 'blossom', summer: 'sun', autumn: 'autumnLeaf', winter: 'snowflake' };

// Полоса под деревом — только вредители у нижней клетки ствола (и у корня): то, что ждёт игрока
// (решение владельца 07.12.2026). Помощники рисуются на самой клетке. Бобр, пока есть куст, — у куста.
export const WAIT_TYPES = new Set(['snake', 'beaver', 'beetle', 'caterpillarGreen', 'caterpillarBlack', 'bear', 'moose', 'vole']); // лось — 08.12.2026, полёвка — 09.12.2026
export function waitingEnts(s) {
  const at = new Set(['root', 'bush']);
  if (s.trunk[0]) at.add(s.trunk[0].id);
  const bush = !!B.bush(s);
  return B.ents(s).filter((e) => at.has(e.at) && WAIT_TYPES.has(e.type) && !e.in && !(bush && e.type === 'beaver'));
}
// Бобры, которые едят куст (рисуются у куста).
export function bushBeavers(s) {
  if (!B.bush(s)) return [];
  const at = new Set(['root', 'bush']);
  if (s.trunk[0]) at.add(s.trunk[0].id);
  return B.ents(s).filter((e) => e.type === 'beaver' && at.has(e.at));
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
// Телефон при входе в полноэкранный режим может очистить скрытые холсты — тогда кеш сбрасывается и спрайты рисуются заново.
export function clearSpriteCache() {
  cache.clear();
  clearArtCache();
}
// Новая графика (22.12.2026): рисунок 32×32 из art.js; старые клетки 16×16 — только если нового рисунка нет.
const ALIAS = { trunk: 'trunk5', branch: 'branchR0', trunkBark: 'trunkBark5', wind: 'hurricane', hurricane: 'wind' }; // 22.12.2026: ветер и ураган поменялись названиями — и значками
function artCanvas(name, outline) {
  const s = artSprite(ALIAS[name] || name);
  if (!s) return null;
  const c = document.createElement('canvas');
  c.width = s.w;
  c.height = s.h;
  const g = c.getContext('2d', { willReadFrequently: true });
  const img = g.createImageData(s.w, s.h);
  const on = (x, y) => x >= 0 && y >= 0 && x < s.w && y < s.h && !!s.px[y * s.w + x];
  const o = [255, 243, 196];
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
    const i = (y * s.w + x) * 4;
    const c0 = s.px[y * s.w + x];
    if (c0) { img.data[i] = c0[0]; img.data[i + 1] = c0[1]; img.data[i + 2] = c0[2]; img.data[i + 3] = 255; }
    else if (outline && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1))) { img.data[i] = o[0]; img.data[i + 1] = o[1]; img.data[i + 2] = o[2]; img.data[i + 3] = 150; }
  }
  g.putImageData(img, 0, 0);
  return c;
}
// outline — светлая обводка в 1 пиксель спрайта, чтобы существо не сливалось со стволом.
export function spriteCanvas(name, outline = false) {
  const key = outline ? `${name}+o` : name;
  if (cache.has(key)) return cache.get(key);
  const art = artCanvas(name, outline);
  if (art) {
    cache.set(key, art);
    return art;
  }
  const rows = SPRITES[name] || derived(name);
  if (!rows) return null;
  const c = document.createElement('canvas');
  c.width = SIZE;
  c.height = SIZE;
  const g = c.getContext('2d', { willReadFrequently: true }); // холст в памяти процессора — телефон его не сбрасывает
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

// Надкушенный куст: из спрайта куста вырезан укус сверху справа.
function derived(name) {
  // осенние листья: зелёный → жёлтый и рыжий (12-й круг)
  if (name.endsWith('Autumn') && SPRITES[name.slice(0, -6)]) {
    const map = { h: 'y', l: 'y', g: 'Y', G: 'n' };
    return SPRITES[name.slice(0, -6)].map((row) => [...row].map((ch) => map[ch] || ch).join(''));
  }
  // зимой листья в инее
  if (name.endsWith('Winter') && SPRITES[name.slice(0, -6)]) {
    const map = { h: 'i', l: 'W', g: 'g', G: 'G' };
    return SPRITES[name.slice(0, -6)].map((row) => [...row].map((ch) => map[ch] || ch).join(''));
  }
  if (name !== 'bushBitten' || !SPRITES.bush) return null;
  const bite = (x, y) => (x - 14.5) ** 2 + (y - 7) ** 2 < 10 || (x - 10.5) ** 2 + (y - 5) ** 2 < 4.5;
  return SPRITES.bush.map((row, y) => [...row].map((ch, x) => (bite(x, y) ? '.' : ch)).join(''));
}

// Огонь: с ui.time (мс) — мерцает и пускает искры, без него — неподвижный.
export function drawFire(g, x, y, C, time, alpha = 0.85) {
  if (time == null) {
    drawSprite(g, 'fire', x, y, C, alpha);
    return;
  }
  const f = Math.sin(time / 80) * 0.5 + Math.sin(time / 47) * 0.5;
  drawSprite(g, 'fire', x, y - f * C * 0.05, C, alpha * (0.85 + 0.15 * f));
  const half = spriteSize(g, C / 2);
  const side = Math.floor(time / 160) % 2;
  drawSprite(g, 'fire', x + (side ? C - half * 0.9 : -half * 0.1), y + C * 0.3 - Math.abs(f) * C * 0.08, half, alpha * 0.8);
  g.fillStyle = '#ffb52e';
  for (let k = 0; k < 4; k++) {
    const ph = (time / 700 + k / 4) % 1;
    g.globalAlpha = (1 - ph) * alpha;
    const px = x + C * (0.2 + 0.6 * (((k * 37) % 10) / 10)) + Math.sin(time / 120 + k) * C * 0.06;
    g.fillRect(px, y + C * 0.55 - ph * C * 1.1, Math.max(2, C / 14), Math.max(2, C / 14));
  }
  g.globalAlpha = 1;
}

export const CARD_ICON = { branch: 'cardBranch', leaf: 'cardLeaf', bark: 'cardBark', trunk: 'cardTrunk' };

const outlined = (name) => { const n = name.split('~')[0]; return LIVING.has(n) || n === 'bossBear'; };

// Существа на поле рисуются с обводкой (решение 03.12.2026: бобр и медведь сливались со стволом).
export function drawSprite(g, name, x, y, size, alpha = 1) {
  const c = spriteCanvas(name, outlined(name));
  if (!c) return;
  if (alpha !== 1) g.globalAlpha = alpha;
  // координаты — по физическим пикселям экрана, чтобы пиксели спрайта не «плыли»
  const k = g.getTransform ? g.getTransform().a || 1 : 1;
  g.drawImage(c, Math.round(x * k) / k, Math.round(y * k) / k, size, size);
  if (alpha !== 1) g.globalAlpha = 1;
}

// То же, но с поворотом: flip — рисунок смотрит влево (все рисунки сделаны лицом вправо)
export function drawFacing(g, name, x, y, size, alpha = 1, flip = false) {
  if (!flip) return drawSprite(g, name, x, y, size, alpha);
  const k = g.getTransform ? g.getTransform().a || 1 : 1;
  g.save();
  g.translate(Math.round(x * k) / k + size, 0);
  g.scale(-1, 1);
  const c = spriteCanvas(name, outlined(name));
  if (alpha !== 1) g.globalAlpha = alpha;
  if (c) g.drawImage(c, 0, Math.round(y * k) / k, size, size);
  g.restore();
  return undefined;
}

// Размер спрайта, кратный 16 физическим пикселям, не больше px.
export function spriteSize(g, px) {
  const k = g.getTransform ? g.getTransform().a || 1 : 1;
  return (Math.max(1, Math.floor((px * k) / SIZE)) * SIZE) / k;
}

export const LEAF_SEASON = { spring: 'Spring', summer: 'Summer', autumn: 'Autumn', winter: 'Winter' };

// --- геометрия

export function cellPos(s, cellId, C) {
  if (cellId === 'root') return { x: TRUNK_COL * C, y: GROUND * C };
  if (cellId === 'bush') return { x: (TRUNK_COL + 1) * C, y: GROUND * C };
  const loc = B.locate(s, cellId);
  if (!loc) return null;
  return { x: (TRUNK_COL + loc.x) * C, y: (GROUND - loc.row) * C };
}

// Прямоугольник цели хода (для подсветки и попадания пальцем).
export function targetRect(s, type, t, C) {
  if (type === 'branch') {
    const loc = B.locate(s, t.cell);
    const k = s.trunk[loc.i][t.side].length;
    const col = t.side === 'L' ? TRUNK_COL - (k + 1) : TRUNK_COL + (k + 1);
    return { x: col * C, y: (GROUND - loc.row) * C, w: C, h: C };
  }
  if (t.cell === 'root') {
    const col = type === 'grass' ? 1 : type === 'hedgehog' ? 2 : type === 'anthill' ? 0 : type === 'worm' ? COLS - 1 : TRUNK_COL + 1;
    return { x: col * C, y: GROUND * C, w: C, h: C };
  }
  if (t.cell === 'bush') {
    if (type === 'flower') return { x: (TRUNK_COL + 2 + t.slot) * C, y: GROUND * C, w: C, h: C };
    if (type === 'bee') {
      const f = s.ents[t.obj];
      return { x: (TRUNK_COL + 2 + (f ? f.slot : 0)) * C, y: GROUND * C, w: C, h: C };
    }
    return { x: (TRUNK_COL + 1) * C, y: GROUND * C, w: C, h: C };
  }
  const p = cellPos(s, t.cell, C);
  if (!p) return null;
  if (type === 'leaf') return { x: p.x, y: p.y + (t.slot === 'leafTop' ? 0 : C / 2), w: C, h: C / 2 };
  return { x: p.x, y: p.y, w: C, h: C };
}

// Прямоугольник места по записи журнала { kind, row, side, k }.
export function posRect(pos, C) {
  if (!pos) return null;
  if (pos.kind === 'trunk') return { x: TRUNK_COL * C, y: (GROUND - pos.row) * C, w: C, h: C };
  if (pos.kind === 'branch') {
    const col = TRUNK_COL + (pos.side === 'L' ? -(pos.k + 1) : pos.k + 1);
    return { x: col * C, y: (GROUND - pos.row) * C, w: C, h: C };
  }
  if (pos.kind === 'bush') return { x: (TRUNK_COL + 1) * C, y: GROUND * C, w: C, h: C };
  if (pos.kind === 'root') return { x: TRUNK_COL * C, y: GROUND * C, w: C, h: C };
  return null;
}

function occupied(s, pos) {
  const t = s.trunk[pos.row - 1];
  if (pos.kind === 'trunk') return !!t;
  if (pos.kind === 'branch') return !!(t && t[pos.side][pos.k]);
  return true;
}

// Клетки, которые пострадают в ход существ: трутовик сгноит клетку ствола, сохнущая омела
// уронит клетку ветки и всё дальше, ворона сломает или обворует свою клетку.
export function threatCells(s) {
  const out = [];
  for (const e of B.ents(s)) {
    if (e.type === 'fungus') {
      const t = B.trunkCell(s, e.at);
      if (t && !t.bark) out.push(e.at);
    } else if (e.type === 'crow') out.push(e.at);
  }
  return out;
}

export function cellRect(s, cellId, C) {
  if (cellId === 'strip') return { x: 0, y: ROWS * C, w: COLS * C, h: stripH(C) };
  if (cellId === 'bush') return { x: (TRUNK_COL + 1) * C, y: GROUND * C, w: C, h: C };
  const p = cellPos(s, cellId, C);
  return p ? { x: p.x, y: p.y, w: C, h: C } : null;
}

// Клетка под точкой (для справки «что на клетке»).
export function cellAt(s, px, py, C) {
  const col = Math.floor(px / C);
  const rowIdx = Math.floor(py / C);
  if (py >= ROWS * C) return waitingEnts(s).length ? 'strip' : null;
  if (rowIdx === GROUND) {
    if (col === TRUNK_COL) return 'root';
    if (col >= TRUNK_COL + 1) return B.bush(s) ? 'bush' : 'root';
    return 'root';
  }
  const row = GROUND - rowIdx;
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
  const sIcon = SEASON_ICON[season];
  const half = spriteSize(g, C / 2);
  // 26.12.2026: слои для анимации осевшего ствола: noBg — без неба и земли, noTree — только то, что на земле
  const layer = !!ui.noBg;
  if (layer) g.clearRect(0, 0, W, H);
  // фон новой графики: небо, дымка, дальний лес, земля — один холст на сезон
  if (!layer) g.drawImage(sceneCanvas(season, COLS, ROWS), 0, 0, W, H);
  // 12-й круг: сезон и погода этого хода на фоне (за деревом)
  if (!ui.noAmbience && !layer) {
    const fcType = s.phase !== 'over' && s.fc && s.fc.weather ? weatherShown(s.cards[s.fc.weather].type, season) : null;
    drawAmbience(g, { season, weather: fcType, t: ui.time, W, Hs: GROUND * C, C });
  }
  // название сезона в левом верхнем углу (верхний ряд никогда не занят: 12-я клетка — сразу победа)
  if (ui.seasonName && !layer) {
    drawSprite(g, sIcon, 4, 4, half);
    const fs = Math.max(11, Math.floor(C / 3.2));
    g.font = `bold ${fs}px monospace`;
    g.textBaseline = 'middle';
    g.fillStyle = 'rgba(40,30,20,0.78)';
    g.fillText(ui.seasonName, 8 + half, 4 + half / 2);
  }
  if (ui.bgOnly) return; // только небо и земля — подложка для анимации

  // разметка рядов: тонкие номера ствола
  g.fillStyle = 'rgba(0,0,0,0.18)';
  g.font = `${Math.max(9, Math.floor(C / 5))}px monospace`;
  g.textBaseline = 'top';
  if (!layer) for (let r = 1; r <= GROUND; r++) g.fillText(String(r), TRUNK_COL * C + 2, (GROUND - r) * C + 2);
  // место следующего роста
  if (s.trunk.length < GROUND && !layer) {
    g.strokeStyle = 'rgba(80,50,20,0.35)';
    g.setLineDash([C / 8, C / 8]);
    g.strokeRect(TRUNK_COL * C + C * 0.25, (GROUND - (s.trunk.length + 1)) * C + 2, C * 0.5, C - 4);
    g.setLineDash([]);
  }

  const small = spriteSize(g, C / 2);
  const hide = ui.hide || null;

  // ствол и ветки (существа и предметы — ниже, одним проходом)
  if (!ui.noTree) s.trunk.forEach((t, i) => {
    const y = (GROUND - 1 - i) * C;
    const x = TRUNK_COL * C;
    for (const side of ['L', 'R']) {
      t[side].forEach((b, k) => {
        const bx = (TRUNK_COL + (side === 'L' ? -(k + 1) : k + 1)) * C;
        drawSprite(g, `branch${side}${Math.min(k, 9)}`, bx, y, C);
        // 12-й круг: осенью листья жёлтые, зимой на ветках и листьях лежит снег; у каждой клетки свой рисунок листвы
        const au = LEAF_SEASON[season];
        const v = (i * 3 + k * 5 + (side === 'L' ? 1 : 0)) % 3;
        if (b.leafTop) drawSprite(g, `leafTop${au}#${v}`, bx, y, C);
        if (b.leafBottom) drawSprite(g, `leafBottom${au}#${v}`, bx, y, C);
        if (season === 'winter') drawSprite(g, b.leafTop ? 'snowLeaf' : 'snowCap', bx, y, C);
      });
    }
    drawSprite(g, `trunk${i + 1}${t.L.length ? 'L' : ''}${t.R.length ? 'R' : ''}`, x, y, C);
    if (t.bark) drawSprite(g, `trunkBark${i + 1}`, x, y, C);
    if (season === 'winter' && i === s.trunk.length - 1) drawSprite(g, 'snowTop', x, y - C, C);
    if (t.hollow) {
      drawSprite(g, 'hollow', x, y, C);
      for (let n = 0; n < t.hollow.nuts; n++) drawSprite(g, 'nut', x + n * (small / 2), y + C - small, small);
    }
    // пожар — под существами, чтобы не закрывать тех, кто сидит на нижней клетке
    if (i === 0 && s.fx.wildfire && !ui.noFire) drawFire(g, x, y, C, ui.time);
    if (i === 0) {
      // те, кто у нижней клетки, нарисованы в полосе под деревом; здесь — только стрелка с числом
      const n = waitingEnts(s).filter((e) => e.at === t.id && !(hide && hide.has(e.id))).length;
      if (n) badge(g, `↓${n}`, x, y + C - Math.max(9, Math.floor(C / 4)) - 2, C);
    }
  });
  if (!layer || ui.noTree) drawSprite(g, 'root', TRUNK_COL * C, GROUND * C, C);

  // существа и предметы
  const pl = entPlacements(g, s, C, ui.waitLabel);
  if (pl.stripLabel && (!layer || ui.noTree) && waitingEnts(s).some((e) => !(hide && hide.has(e.id)))) {
    const sh = stripH(C);
    g.font = `bold ${Math.max(9, Math.floor(sh / 2.2))}px monospace`;
    g.textBaseline = 'middle';
    g.fillStyle = '#f3e2c4';
    g.fillText(pl.stripLabel, 4, ROWS * C + sh / 2);
  }
  drawPlacements(g, pl.items, hide, C, ui.time);
  if (s.flood && !ui.noFlood) drawPond(g, C, pondLevel(s), ui.time);
  // 14-й круг (решение владельца 16.12.2026): вредители этого хода — бледно, в оранжевой пунктирной рамке, там, где сядут
  // кто будет ждать у ствола — правее тех, кто там уже стоит
  let sx = Math.max(0, ...pl.items.filter((it) => it.y >= ROWS * C && !(hide && hide.has(it.id))).map((it) => it.x + it.size + (it.twin || 0))) + 4;
  for (const it of ui.ghosts || []) if (it.y >= ROWS * C) { it.x = sx; sx += it.size + 4; }
  for (const it of ui.ghosts || []) {
    drawFacing(g, liveSprite(it.sprite, ui.time, it.id), it.x, it.y, it.size, 0.55, it.flip);
    g.strokeStyle = '#ff8a00';
    g.lineWidth = Math.max(2, C / 18);
    g.setLineDash([C / 10, C / 12]);
    g.strokeRect(it.x + 1, it.y + 1, it.size - 2, it.size - 2);
    g.setLineDash([]);
  }

  // что пропало за прошлый ход: метки на тех местах, где оно было
  if (!layer) for (const m of ui.lost || []) {
    const r = posRect(m.pos, C);
    if (!r) continue;
    if (m.icon && !occupied(s, m.pos)) drawSprite(g, m.icon, r.x, r.y, C, 0.55);
    g.strokeStyle = '#d13a22';
    g.lineWidth = Math.max(2, C / 16);
    g.setLineDash([C / 8, C / 10]);
    g.strokeRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4);
    g.setLineDash([]);
  }

  // что пострадает, когда игрок закончит ход: оранжевая пунктирная рамка и «!»
  if (!ui.noThreats && !ui.noTree) {
    for (const cellId of threatCells(s)) {
      const r = cellRect(s, cellId, C);
      if (!r) continue;
      g.strokeStyle = '#ff9a1f';
      g.lineWidth = Math.max(2, C / 14);
      g.setLineDash([C / 6, C / 10]);
      g.strokeRect(r.x + 3, r.y + 3, r.w - 6, r.h - 6);
      g.setLineDash([]);
      const fs = Math.max(10, Math.floor(C / 3.2));
      g.font = `bold ${fs}px monospace`;
      g.textBaseline = 'top';
      g.fillStyle = '#ff9a1f';
      g.fillRect(r.x + r.w - fs * 0.8 - 3, r.y + 3, fs * 0.8, fs + 1);
      g.fillStyle = '#2a1500';
      g.fillText('!', r.x + r.w - fs * 0.8 - 3 + fs * 0.15, r.y + 4);
    }
  }

  // эффекты
  if (s.fx.fireRing && !ui.noFire) {
    drawFire(g, 0, GROUND * C, C, ui.time, 0.9);
    drawFire(g, (COLS - 1) * C, GROUND * C, C, ui.time == null ? null : ui.time + 333, 0.9);
  }
  // гололёд (10-й круг): сосульки по краям земли
  if (layer && !ui.noTree) return;
  if (s.fx.ice === s.turn) {
    drawSprite(g, 'ice', 0, GROUND * C, C);
    drawSprite(g, 'ice', (COLS - 1) * C, GROUND * C, C);
  }
  if (s.fx.smoke) {
    const tt = ui.time || 0;
    for (let r = 0; r < GROUND; r += 2) {
      const dx = Math.sin(tt / 1400 + r) * C * 0.35;
      drawSprite(g, 'smoke', (r % 4 === 0 ? 1 : 5) * C + dx, r * C - ((tt / 60) % C) * 0.3, C, 0.45);
      drawSprite(g, 'smoke', TRUNK_COL * C - dx, (r + 1) * C, C, 0.3);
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
  const tb = g.textBaseline;
  g.textBaseline = 'top';
  g.fillText(text, x + C - w + 2, y + 1);
  g.textBaseline = tb;
}

// Где нарисовано каждое существо и предмет (одно место на id) — общий расчёт для поля и анимации.
// grp — одинаковые на одном месте рисуются одной картинкой с числом.
// рост существ относительно клетки (решение владельца 22.12.2026)
// где верх ветки в клетке (доля высоты) и нижний ряд ног в рисунке существа
const PERCH = 14.5 / 32;
const feetCache = new Map();
function footRow(type) {
  if (!feetCache.has(type)) {
    const s = artSprite(type);
    let low = ART_SIZE - 1;
    if (s) while (low > 0 && !s.px.slice(low * s.w, (low + 1) * s.w).some(Boolean)) low--;
    feetCache.set(type, low);
  }
  return feetCache.get(type);
}
export const CREATURE_SCALE = {
  moose: 1.4, bear: 1.3, beaver: 1.15, wolf: 1.1, boar: 1.15, fox: 1.0, eagle: 1.05, owl: 0.9, snake: 0.9, crow: 0.85,
  bird: 0.8, woodpecker: 0.8, cuckoo: 0.8, hedgehog: 0.75, squirrel: 0.75, vole: 0.5,
  caterpillarGreen: 0.5, caterpillarBlack: 0.5, butterflyGreen: 0.5, butterflyBlack: 0.5,
  bee: 0.45, leafBeetle: 0.4, beetle: 0.33,
};

export function entPlacements(g, s, C, waitLabel) {
  const small = spriteSize(g, C / 2);
  const items = [];
  // 22.12.2026 (владелец): размеры существ соразмерны друг другу — лось и медведь крупнее клетки,
  // короед втрое мельче прежнего. Клетка (или угол клетки) — место; рост задаёт CREATURE_SCALE.
  const k = g.getTransform ? g.getTransform().a || 1 : 1;
  const put = (e, x, y, size, extra = {}) => {
    const sc = extra.noScale || extra.sprite && extra.sprite !== e.type ? null : CREATURE_SCALE[e.type];
    if (sc) {
      const full = size >= C * 0.9;
      const ns = Math.max(Math.round(10 * k), Math.round((full ? C * sc : Math.min(C * sc, size)) * k)) / k;
      x += (size - ns) / 2;
      y += full ? size - ns : (size - ns) / 2;
      size = ns;
    }
    if (extra.perch != null) y = extra.perch - (size * (footRow(e.type) + 1)) / ART_SIZE;
    items.push({ id: e.id, type: e.type, sprite: e.type, x, y, size, ...extra });
  };
  bossPlacements(s, C, items);
  // ствол: белка в дупле по центру, остальные — стопкой (кроме нижней клетки)
  const away = new Set([...waitingEnts(s), ...bushBeavers(s)].map((e) => e.id));
  s.trunk.forEach((t, i) => {
    const x = TRUNK_COL * C;
    const y = (GROUND - 1 - i) * C;
    // 18.12.2026: орёл-сторож сидит на самой верхушке — над верхней клеткой ствола, даже если ствол
    // с тех пор вырос или осел (клетка, на которую он сел, могла оказаться ниже)
    const guard = (e) => e.type === 'eagle' && e.guard;
    let here = B.entsAt(s, t.id).filter((e) => !away.has(e.id) && !guard(e));
    if (i === s.trunk.length - 1) {
      for (const e of B.entsOfType(s, 'eagle')) if (guard(e) && !away.has(e.id)) put(e, x, Math.max(0, y - C * 0.78), C);
    }
    // белка или кукушка в дупле — по центру клетки (10-й круг: кукушка занимает дупло)
    const inHollow = (e) => e.type === 'squirrel' || e.slot === 'hollow';
    for (const e of here) if (e.type === 'fungus') put(e, x, y + C - small, small); // трутовик — на коре слева внизу
    const types = [];
    for (const e of here) if (LIVING.has(e.type) && !inHollow(e) && !e.in && !types.includes(e.type)) types.push(e.type);
    for (const e of here) {
      if (!LIVING.has(e.type) || inHollow(e) || e.in) continue;
      const idx = types.indexOf(e.type);
      if (idx === 0) put(e, x, y, C, { grp: `c${t.id}:${e.type}`, cnt: 'cell' });
      else {
        const corners = [[C - small, 0], [0, C - small], [0, 0]];
        const [dx, dy] = corners[(idx - 1) % 3];
        put(e, x + dx, y + dy, small, { grp: `c${t.id}:${e.type}` });
      }
    }
    // кто в дупле — поверх остальных, чтобы его не закрыл короед или бобр
    for (const e of here) if (inHollow(e)) put(e, x + (C - small) / 2, y + (C - small) / 2, small);
    for (const side of ['L', 'R']) t[side].forEach((b, k) => branchPlacements(g, s, b, (TRUNK_COL + (side === 'L' ? -(k + 1) : k + 1)) * C, y, C, small, put));
  });
  // корень
  for (const e of B.ents(s)) {
    if (e.at !== 'root' && e.at !== 'bush') continue;
    if (e.type === 'grass') put(e, 1 * C, GROUND * C, C);
    else if (e.type === 'anthill') put(e, 0, GROUND * C, C); // муравейник — левый край земли
    else if (e.type === 'hedgehog') put(e, 2 * C, GROUND * C, C); // ёж — между травой и стволом
    else if (e.type === 'worm') put(e, (COLS - 1) * C, GROUND * C, C); // 13-й круг: клубок червей — правый край земли
    else if (e.type === 'nutsFallen') {
      // 10-й круг: орехи копятся кучей — число над кучей
      const n = e.n ?? 2;
      put(e, 2 * C, GROUND * C + C - small, small, { sprite: 'nut', twin: n > 1 ? small / 2 : 0, tag: n > 1 ? { text: `×${n}`, x: 2 * C + small * 1.5 - C, y: GROUND * C + C - small - Math.max(9, Math.floor(C / 4)) - 3 } : null });
    }
    else if (e.type === 'bush') put(e, (TRUNK_COL + 1) * C, GROUND * C, C, { sprite: e.hive ? 'bushHive' : e.eaten ? 'bushBitten' : 'bush', badge: e.eaten ? `${e.eaten}/2` : null });
    else if (e.type === 'flower' && e.at === 'bush') put(e, (TRUNK_COL + 2 + (e.slot || 0)) * C, GROUND * C, C);
    else if (e.type === 'bee' && e.at === 'bush') put(e, (TRUNK_COL + 1) * C + C - small, GROUND * C, small); // пчела на кусте (опыт tree-v32)
    else if (e.type === 'applesFallen') {
      // 22.12.2026: упавшие яблоки — кучкой у корня, число над кучей
      const n = e.t ? e.t.length : 1;
      const ax = TRUNK_COL * C + C - small * 1.3; // у корня справа (ёж и орехи — слева)
      put(e, ax, GROUND * C + C - small, small, { sprite: 'appleFallen', twin: n > 1 ? small / 2 : 0, tag: n > 1 ? { text: `×${n}`, x: ax + small * 1.5 - C, y: GROUND * C + C - small - Math.max(9, Math.floor(C / 4)) - 3 } : null });
    }
  }
  // упавшие яйца — кучкой справа внизу во 2-й клетке земли (решение владельца 10.12.2026)
  // до трёх яиц рядом, остальные — под третьим; число — над кучкой
  const ge = s.groundEggs || 0;
  const step = Math.round(small * 0.6);
  const ex = 1 * C + Math.round(C * 0.08);
  const ey = GROUND * C + C - small - Math.round(C * 0.04);
  for (let i = 0; i < ge; i++) {
    const k = Math.min(i, 2);
    const it = { id: `groundEgg${i + 1}`, type: 'groundEgg', sprite: 'egg', x: ex + k * step, y: ey, size: small };
    if (i === 0 && ge > 1) it.tag = { text: `×${ge}`, x: ex + Math.min(ge - 1, 2) * step + small - C, y: ey - Math.max(9, Math.floor(C / 4)) - 3 };
    items.push(it);
  }
  // бобры у куста: сидят справа от куста вплотную, мордой к нему (рисунок зеркальный)
  const bb = C; // 22.12.2026: бобр у куста — в полный рост (размер задаёт CREATURE_SCALE)
  for (const e of bushBeavers(s)) put(e, (TRUNK_COL + 2) * C - bb * 0.3, GROUND * C + C - bb, bb, { grp: 'bushBeaver', cnt: 'small', flip: true });
  // полоса под деревом: кто сходит, когда вы закончите ход
  const waiting = waitingEnts(s);
  let stripLabel = null;
  if (waiting.length) {
    const sh = stripH(C);
    const y0 = ROWS * C;
    const ic = spriteSize(g, sh);
    g.font = `bold ${Math.max(9, Math.floor(sh / 2.2))}px monospace`;
    let x = 4;
    if (waitLabel) {
      stripLabel = waitLabel;
      x += g.measureText(waitLabel).width + 6;
    }
    const groups = new Map();
    for (const e of waiting) {
      const k = `${e.type}|${e.hungry ? 1 : 0}`;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(e);
    }
    for (const [k, list] of groups) {
      for (const e of list) put(e, x, y0 + (sh - ic) / 2, ic, { grp: `w${k}`, cnt: 'strip', hungry: !!e.hungry, noScale: true });
      const n = list.length;
      const lbl = `${list[0].hungry ? '!' : ''}${n > 1 ? `×${n}` : ''}`;
      x += ic + 1 + (lbl ? g.measureText(lbl).width : 0) + 6;
    }
  }
  return { items, stripLabel };
}

// 26.12.2026: супер-дебафы стоят на земле справа, позади всех. Это не существа партии (в s.ents их нет),
// поэтому у них свои id «boss:…» — приход, уход и движение считаются по ним так же, как у остальных.
export const CROW_X = [4.7, 5.35, 6.0, 4.05];
function bossPlacements(s, C, items) {
  const b = s.boss;
  if (!b) return;
  const at = (id, type, sprite, x, size, flip) => items.push({ id: `boss:${id}`, type, sprite, x: Math.min(x * C, COLS * C - size * C), y: (ROWS - size) * C, size: size * C, flip, boss: true });
  if (b.type === 'beavers') {
    if (b.dam) at('dam', 'dam', `dam${Math.min(3, b.dam)}`, 5.5, 1.5);
    at('b2', 'beaver', 'beaver', 5.0, 0.95, true);
    at('b3', 'beaver', 'beaver', 4.15, 0.62, false);
    at('b1', 'beaver', 'beaver', 4.45, 1.1, true);
  } else if (b.type === 'bear') at('bear', 'bossBear', 'bossBear', 5.1, 1.85, true);
  else for (let k = 0; k < b.n; k++) at(`c${k + 1}`, 'crow', 'crow', CROW_X[k], 0.85, true);
}

// Пруд за плотиной: 1 — полный, 0 — воды нет. С каждым ходом воды меньше.
export const pondLevel = (s) => (s.flood ? 0.4 + 0.6 * Math.min(1, (s.boss?.pond ?? 4) / 4) : 0);
export function drawPond(g, C, level, time = 0) {
  if (level <= 0) return;
  const px = Math.max(1, Math.round(C / 16));
  const h = Math.round((C * 0.62 * level) / px) * px;
  const top = ROWS * C - h;
  const right = 5.75 * C; // до плотины
  g.save();
  g.globalAlpha = 0.72;
  g.fillStyle = '#2f7fae';
  g.fillRect(0, top, right, h);
  g.globalAlpha = 0.8;
  g.fillStyle = '#1f5f8c';
  g.fillRect(0, top + h * 0.6, right, h * 0.4);
  const n = Math.floor(right / px);
  for (let i = 0; i < n; i++) {
    const w = Math.sin(i * 0.35 + (time || 0) / 420) + Math.sin(i * 0.13 - (time || 0) / 700);
    g.globalAlpha = 0.9;
    g.fillStyle = w > 0.6 ? '#e6fbff' : '#8fd0ea';
    g.fillRect(i * px, top - (w > 0.6 ? px : 0), px, px);
    if ((i * 7) % 23 === 0) { g.fillStyle = '#a9dcf0'; g.fillRect(((i * px + (time || 0) / 60) % right), top + h * 0.4, px * 3, px); }
  }
  g.restore();
}

function branchPlacements(g, s, b, x, y, C, small, put) {
  const bird = spriteSize(g, C * 0.72);
  const here = B.entsAt(s, b.id);
  const obj = here.find((e) => !e.in && ['nest', 'flower', 'apple'].includes(e.type));
  // Решение 03.12.2026: при листьях предмет рисуется меньше и по центру, чтобы были видны и лист, и предмет.
  const os = b.leafTop || b.leafBottom ? spriteSize(g, (C * 2) / 3) : C;
  if (obj) {
    const nx = x + (C - os) / 2;
    const ny = y + (C - os) / 2;
    // 14-й круг (решение владельца 16.12.2026): яйца лежат в чаше гнезда — рисуются до гнезда,
    // передний край гнезда закрывает их низ.
    const inside = B.contents(s, obj.id);
    const eggs = obj.type === 'nest' ? inside.filter((e) => ['egg', 'redEgg', 'crowEgg', 'eagleEgg'].includes(e.type)) : [];
    const es = os * 0.55;
    const gap = eggs.length > 2 ? os * 0.2 : os * 0.14;
    eggs.forEach((e, k) => put(e, nx + (os - es) / 2 + (k - (eggs.length - 1) / 2) * gap, ny + os * 0.06, es));
    put(obj, nx, ny, os);
    for (const e of inside) {
      if (eggs.includes(e)) continue;
      if (['egg', 'redEgg', 'crowEgg', 'eagleEgg'].includes(e.type)) put(e, x + C - small, y + C - small, small);
      else if (LIVING.has(e.type)) put(e, x + (C - bird) / 2, y - bird * 0.12, bird); // 22.12.2026: птица в гнезде крупнее
    }
  }
  for (const e of here) {
    if (e.in || !LIVING.has(e.type)) continue;
    // 18.12.2026: гусеница висит под веткой (потом кокон); гусеница на омеле — справа внизу, рядом с омелой
    if (e.hang != null) put(e, x + (C - small) / 2, y + C - small, small, { sprite: e.cocoon ? 'cocoon' : `${e.type}Hang` });
    else if (e.type === 'leafBeetle') put(e, x + C - small, y + (b.leafTop ? 0 : C - small), small); // листоед — на листе
    else if (e.slot === 'leafTop') put(e, x + C - small, y, small);
    else if (e.slot === 'leafBottom') put(e, x + C - small, y + C - small, small);
    else {
      // 23.12.2026 (владелец: «птица сидит под веткой»): ноги стоят на ветке, а не на дне клетки
      put(e, x, y, C, { perch: y + C * PERCH });
    }
  }
}

// 22.12.2026: существа шевелятся — кадр по времени, у каждого свой сдвиг (по id), чтобы не двигались хором
function idSeed(id) {
  let h = 0;
  for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return Math.abs(h % 1000) / 1000;
}
function liveSprite(name, time, id) {
  if (!time) return name;
  const f = idleFrame(name, time, idSeed(id));
  return f !== name && hasArt(f) ? f : name;
}
export function drawPlacements(g, items, hide, C, time = 0) {
  const seen = new Map();
  for (const it of items) {
    if (hide && hide.has(it.id)) continue;
    if (it.grp) {
      if (seen.has(it.grp)) {
        seen.get(it.grp).n++;
        continue;
      }
      seen.set(it.grp, { it, n: 1 });
    }
    const sp = liveSprite(it.sprite, time, it.id);
    drawFacing(g, sp, it.x, it.y, it.size, 1, it.flip);
    if (it.twin) drawSprite(g, sp, it.x + it.twin, it.y, it.size);
    if (it.badge) badge(g, it.badge, it.x, it.y, C);
    if (it.tag) badge(g, it.tag.text, it.tag.x, it.tag.y, C);
  }
  // числа у одинаковых
  for (const { it, n } of seen.values()) {
    if (it.cnt === 'cell' && n > 1) badge(g, `×${n}`, it.x, it.y + C - Math.max(9, Math.floor(C / 4)) - 2, C);
    if (it.cnt === 'small' && n > 1) badge(g, `×${n}`, it.x + it.size - C, it.y, C);
    if (it.cnt === 'strip' && (n > 1 || it.hungry)) {
      const sh = it.size;
      g.font = `bold ${Math.max(9, Math.floor(stripH(C) / 2.2))}px monospace`;
      g.textBaseline = 'middle';
      g.fillStyle = it.hungry ? '#ffb4a8' : '#f3e2c4';
      g.fillText(`${it.hungry ? '!' : ''}${n > 1 ? `×${n}` : ''}`, it.x + sh + 1, it.y + sh / 2);
    }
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
    // прогноз погоды на этот ход (решение владельца 08.12.2026) — в клетке текущего хода
    const fc = i + 1 === s.turn && s.phase !== 'over' && s.fc && s.fc.weather ? weatherShown(s.cards[s.fc.weather].type, season) : null;
    if (w) drawSprite(g, w, x + (cw - icon) / 2, y + 1 + (cw - icon) / 2, icon);
    else if (fc) drawSprite(g, fc, x + (cw - icon) / 2, y + 1 + (cw - icon) / 2, icon);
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
