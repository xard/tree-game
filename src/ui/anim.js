// Анимация хода (решение владельца 07.12.2026): ход проигрывается по шагам — рост, раздача,
// каждое существо, каждый дебаф, погода, конец хода. Шаг = разница двух снимков поля:
// кто переместился, кто ушёл или упал, кто появился, какие клетки пропали или выросли.
// Подпись шага — строка журнала. Нажатие на поле — сразу к концу хода.

import { eventText } from '../i18n.js';
import { iconOf } from './log.js';
import {
  COLS, boardH, drawBoard, drawSprite, entPlacements, posRect, spriteSize,
} from './render.js';

const TRUNK_COL = 3;

// --- подготовка шагов

// frames: [{ s: состояние без журнала, n: длина журнала }], log — журнал итогового состояния.
export function buildSteps(frames, log) {
  const steps = [];
  for (let i = 1; i < frames.length; i++) {
    const prev = frames[i - 1];
    const cur = frames[i];
    const events = log.slice(prev.n, cur.n);
    steps.push({ prev: prev.s, cur: cur.s, events });
  }
  return steps;
}

function trunkIndex(s) {
  const m = new Map();
  s.trunk.forEach((t, i) => m.set(t.id, i));
  return m;
}
function branchIndex(s) {
  const m = new Map();
  s.trunk.forEach((t, i) => {
    for (const side of ['L', 'R']) t[side].forEach((b, k) => m.set(b.id, { i, side, k, b }));
  });
  return m;
}
const branchRect = (C, { i, side, k }) => ({
  x: (TRUNK_COL + (side === 'L' ? -(k + 1) : k + 1)) * C, y: (9 - i) * C, w: C, h: C,
});
const trunkRect = (C, i) => ({ x: TRUNK_COL * C, y: (9 - i) * C, w: C, h: C });

// Что изменилось между двумя снимками.
function diff(g, step, C, waitLabel) {
  const { prev, cur, events } = step;
  const pp = new Map(entPlacements(g, prev, C, waitLabel).items.map((x) => [x.id, x]));
  const cp = new Map(entPlacements(g, cur, C, waitLabel).items.map((x) => [x.id, x]));
  const removedBy = new Map();
  for (const e of events) if (e.type === 'removed') removedBy.set(e.id, e);
  const moved = [];
  const removed = [];
  const added = [];
  for (const [id, a] of pp) {
    const b = cp.get(id);
    if (!b) removed.push({ it: a, ev: removedBy.get(id) });
    else if (a.x !== b.x || a.y !== b.y || a.size !== b.size || a.sprite !== b.sprite) moved.push({ a, b });
  }
  for (const [id, b] of cp) if (!pp.has(id)) added.push({ it: b, ent: cur.ents[id] });

  const ti0 = trunkIndex(prev);
  const ti1 = trunkIndex(cur);
  const bi0 = branchIndex(prev);
  const bi1 = branchIndex(cur);
  const lostTrunk = [...ti0].filter(([id]) => !ti1.has(id)).map(([, i]) => i);
  const grownTrunk = [...ti1].filter(([id]) => !ti0.has(id)).map(([, i]) => i);
  const lostBranch = [...bi0].filter(([id]) => !bi1.has(id)).map(([, v]) => v);
  const grownBranch = [...bi1].filter(([id]) => !bi0.has(id)).map(([, v]) => v);
  const sink = lostTrunk.length ? Math.min(...lostTrunk) : -1;
  const leafGone = [];
  const leafNew = [];
  for (const [id, v0] of bi0) {
    const v1 = bi1.get(id);
    if (!v1) continue;
    for (const slot of ['leafTop', 'leafBottom']) {
      if (v0.b[slot] && !v1.b[slot]) leafGone.push({ ...v0, slot });
      if (!v0.b[slot] && v1.b[slot]) leafNew.push({ ...v1, slot });
    }
  }
  const barkGone = [];
  const barkNew = [];
  for (const [id, i0] of ti0) {
    if (!ti1.has(id)) continue;
    const i1 = ti1.get(id);
    const t0 = prev.trunk[i0];
    const t1 = cur.trunk[i1];
    if (t0.bark && !t1.bark) barkGone.push(i0);
    if (!t0.bark && t1.bark) barkNew.push(i1);
    if (!t0.hollow && t1.hollow) barkNew.push(i1);
  }
  const weather = events.find((e) => e.type === 'weather');
  const changes = moved.length + removed.length + added.length + lostTrunk.length + grownTrunk.length
    + lostBranch.length + grownBranch.length + leafGone.length + leafNew.length + barkGone.length + barkNew.length;
  return {
    moved, removed, added, lostTrunk, grownTrunk, lostBranch, grownBranch, sink, leafGone, leafNew,
    barkGone, barkNew, weather, changes,
  };
}

// --- отрисовка шага

const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const lerp = (a, b, t) => a + (b - a) * t;

// уходят с дерева сами — улетают вверх; съедены — сжимаются; остальное — падает
const FLY = new Set(['thunder', 'nothingToEat', 'noBark', 'noFlowers', 'lost', 'flewAway', 'done', 'hiveDone', 'fed', 'noTrunk', 'hive', 'nuts', 'expired']);
const EATEN = new Set(['snake', 'bird', 'woodpecker', 'eagle', 'cuckoo', 'chick', 'hatch', 'grow', 'grows', 'metamorph', 'bushPlanted', 'leaves', 'beaver']);
const HIT = new Set([
  'beaverGnaws', 'beetleEats', 'caterpillarEats', 'hungryBites', 'burn', 'snakeBites', 'bearSweeps', 'beaverEatsBush',
  'woodpeckerEats', 'birdEats', 'snakeEatsEgg', 'bearEatsHoney', 'fireBranches', 'lightningBranch', 'trunkLost', 'branchCellLost',
]);

function offscreen(W, H, dpr) {
  const c = document.createElement('canvas');
  c.width = Math.round(W * dpr);
  c.height = Math.round(H * dpr);
  const g = c.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.imageSmoothingEnabled = false;
  return { c, g };
}

function blit(g, img, dpr, r, dx = r.x, dy = r.y, alpha = 1) {
  if (r.w <= 0 || r.h <= 0) return;
  if (alpha !== 1) g.globalAlpha = Math.max(0, alpha);
  g.drawImage(img, r.x * dpr, r.y * dpr, r.w * dpr, r.h * dpr, dx, dy, r.w, r.h);
  if (alpha !== 1) g.globalAlpha = 1;
}

function hitRect(e, d, C) {
  if (e.type === 'beaverEatsBush') {
    const bush = [...d.prevPl.values()].find((x) => x.type === 'bush');
    return bush ? { x: bush.x, y: bush.y, w: C, h: C } : null;
  }
  return e.pos ? posRect(e.pos, C) : null;
}

// Готовит шаг: картинки «до» и «после», подложку, список эффектов. Возвращает draw(t) и длительность.
function prepareStep(g, step, C, dpr, uiFor, lang) {
  const waitLabel = uiFor(step.cur).waitLabel;
  const d = diff(g, step, C, waitLabel);
  d.prevPl = new Map(entPlacements(g, step.prev, C, waitLabel).items.map((x) => [x.id, x]));
  const caption = step.events.map((e) => eventText(lang, e)).filter(Boolean).slice(0, 2).join(' · ');
  const hits = step.events.filter((e) => HIT.has(e.type)).map((e) => ({ e, r: hitRect(e, d, C) })).filter((h) => h.r);
  if (!d.changes && !d.weather && !hits.length) {
    return caption && step.events.some((e) => e.type === 'growBlocked' || e.type === 'fireOut' || e.type === 'frozen' || e.type === 'extraMoves')
      ? { caption, ms: 650, draw: null }
      : null;
  }
  const W = COLS * C;
  const H = boardH(C);
  const hidePrev = new Set([...d.removed.map((x) => x.it.id), ...d.moved.map((x) => x.a.id)]);
  const hideCur = new Set([...d.added.map((x) => x.it.id), ...d.moved.map((x) => x.b.id)]);
  const prevImg = offscreen(W, H, dpr);
  drawBoard(prevImg.g, step.prev, C, { ...uiFor(step.prev), hide: hidePrev });
  const curImg = offscreen(W, H, dpr);
  drawBoard(curImg.g, step.cur, C, { ...uiFor(step.cur), hide: hideCur });
  const bg = offscreen(W, H, dpr);
  drawBoard(bg.g, step.cur, C, { ...uiFor(step.cur), bgOnly: true });
  const small = spriteSize(g, C / 2);

  const draw = (t) => {
    const e = ease(t);
    g.clearRect(0, 0, W, H);
    // основа: поле «после»; если ствол осел — верх «до» съезжает вниз
    if (d.sink >= 0) {
      const n = d.lostTrunk.length;
      const yTop = (9 - d.sink) * C; // верх потерянной клетки
      blit(g, bg.c, dpr, { x: 0, y: 0, w: W, h: H });
      blit(g, curImg.c, dpr, { x: 0, y: yTop + C, w: W, h: H - yTop - C });
      blit(g, prevImg.c, dpr, { x: 0, y: 0, w: W, h: yTop - (n - 1) * C }, 0, e * C * n);
    } else {
      blit(g, curImg.c, dpr, { x: 0, y: 0, w: W, h: H });
    }
    // выросшее: ствол растёт снизу вверх, остальное проявляется
    for (const i of d.grownTrunk) {
      const r = trunkRect(C, i);
      blit(g, bg.c, dpr, { x: r.x, y: r.y, w: C, h: C * (1 - e) });
    }
    for (const v of d.grownBranch) {
      const r = branchRect(C, v);
      const k = 1 - e; // ветка вытягивается от ствола
      const w = C * k;
      blit(g, bg.c, dpr, { x: v.side === 'L' ? r.x : r.x + C - w, y: r.y, w, h: C });
    }
    for (const v of d.leafNew) {
      const r = branchRect(C, v);
      const half = { x: r.x, y: r.y + (v.slot === 'leafTop' ? 0 : C / 2), w: C, h: C / 2 };
      blit(g, bg.c, dpr, half, half.x, half.y, 1 - e);
      blit(g, prevImg.c, dpr, half, half.x, half.y, (1 - e) * 0.9);
    }
    for (const i of d.barkNew) {
      const r = trunkRect(C, i);
      blit(g, prevImg.c, dpr, r, r.x, r.y, 1 - e);
    }
    // пропавшие клетки — падают кусками
    for (const i of d.lostTrunk) {
      const r = trunkRect(C, i);
      g.save();
      g.globalAlpha = Math.max(0, 1 - e);
      g.translate(r.x + C / 2, r.y + C / 2 + e * e * C * 1.6);
      g.rotate(e * 0.5);
      g.drawImage(prevImg.c, r.x * dpr, r.y * dpr, C * dpr, C * dpr, -C / 2, -C / 2, C, C);
      g.restore();
    }
    for (const v of d.lostBranch) {
      const r = branchRect(C, v);
      g.save();
      g.globalAlpha = Math.max(0, 1 - e);
      g.translate(r.x + C / 2, r.y + C / 2 + e * e * C * 2.2);
      g.rotate((v.side === 'L' ? -1 : 1) * e * 0.9);
      g.drawImage(prevImg.c, r.x * dpr, r.y * dpr, C * dpr, C * dpr, -C / 2, -C / 2, C, C);
      g.restore();
    }
    // опавшие листья — кружатся вниз
    for (const v of d.leafGone) {
      const r = branchRect(C, v);
      const sway = Math.sin(e * Math.PI * 3) * C * 0.25;
      drawSprite(g, v.slot, r.x + sway, r.y + e * C * 1.8, C, Math.max(0, 1 - e));
    }
    for (const i of d.barkGone) {
      const r = trunkRect(C, i);
      drawSprite(g, 'trunkBark', r.x + Math.sin(e * 30) * C * 0.04, r.y + e * C * 0.3, C, Math.max(0, 1 - e));
    }
    // существа и предметы
    for (const { a, b } of d.moved) {
      const hop = -Math.sin(Math.PI * e) * C * 0.3;
      drawSprite(g, a.sprite, lerp(a.x, b.x, e), lerp(a.y, b.y, e) + hop, lerp(a.size, b.size, e));
    }
    for (const { it, ev } of d.removed) {
      const cause = ev ? ev.cause : null;
      const a = Math.max(0, 1 - e);
      if (cause === 'wind') drawSprite(g, it.sprite, it.x + e * C * 3, it.y - Math.sin(e * Math.PI) * C * 0.5, it.size, a);
      else if (FLY.has(cause)) drawSprite(g, it.sprite, it.x + e * C * 0.8, it.y - e * C * 2.5, it.size, a);
      else if (EATEN.has(cause)) {
        const sz = it.size * (1 - e * 0.9);
        drawSprite(g, it.sprite, it.x + (it.size - sz) / 2, it.y + (it.size - sz) / 2, sz, a);
      } else {
        // упал с дерева
        g.save();
        g.globalAlpha = a;
        g.translate(it.x + it.size / 2, it.y + it.size / 2 + e * e * (H - it.y) * 0.8);
        g.rotate(e * 2.5);
        drawSprite(g, it.sprite, -it.size / 2, -it.size / 2, it.size);
        g.restore();
      }
    }
    for (const { it, ent } of d.added) {
      if (ent && ent.card && step.cur.cards[ent.card]?.deck === 'debuff') {
        // вредитель приходит сбоку по земле
        const from = it.x < W / 2 ? -it.size : W;
        drawSprite(g, it.sprite, lerp(from, it.x, e), it.y - Math.abs(Math.sin(e * Math.PI * 4)) * C * 0.12, it.size);
      } else {
        const sz = it.size * Math.min(1, e * 1.3);
        drawSprite(g, it.sprite, it.x + (it.size - sz) / 2, it.y + (it.size - sz) / 2, sz);
      }
    }
    // удары: рамка, тряска, значок
    for (const { e: ev, r } of hits) {
      const pulse = Math.sin(Math.min(1, t * 1.6) * Math.PI);
      g.strokeStyle = `rgba(214,48,30,${0.9 * pulse})`;
      g.lineWidth = Math.max(2, C / 14);
      const j = Math.sin(t * 40) * C * 0.05 * pulse;
      g.strokeRect(r.x + 2 + j, r.y + 2, r.w - 4, r.h - 4);
      const ic = iconOf(ev);
      if (ic) {
        const s = small * (0.6 + 0.4 * pulse);
        g.fillStyle = `rgba(255,250,235,${0.9 * pulse})`;
        g.beginPath();
        g.arc(r.x + r.w / 2, r.y - s * 0.35, s * 0.7, 0, Math.PI * 2);
        g.fill();
        drawSprite(g, ic, r.x + r.w / 2 - s / 2, r.y - s * 0.35 - s / 2, s, pulse);
      }
    }
    if (d.weather) drawWeather(g, d.weather, t, W, C);
  };
  const ms = d.weather ? 1100 : d.changes ? 560 : 420;
  return { caption, ms, draw };
}

function drawWeather(g, ev, t, W, C) {
  const H = 10 * C;
  const a = Math.sin(Math.min(1, t) * Math.PI);
  const big = C * 2;
  drawSprite(g, ev.what, W / 2 - big / 2, H * 0.28 - big / 2, big, a);
  g.save();
  g.globalAlpha = a * 0.8;
  if (ev.what === 'rain') {
    g.strokeStyle = '#2f6fb0';
    g.lineWidth = Math.max(1, C / 24);
    for (let k = 0; k < 40; k++) {
      const x = ((k * 97) % 100) / 100 * W;
      const y = (((k * 53) % 100) / 100 * H + t * H * 1.5) % H;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x - C * 0.08, y + C * 0.3);
      g.stroke();
    }
  } else if (ev.what === 'wind') {
    g.strokeStyle = '#ffffff';
    g.lineWidth = Math.max(1, C / 20);
    for (let k = 0; k < 12; k++) {
      const y = ((k * 37) % 100) / 100 * H;
      const x = ((k * 61) % 100) / 100 * W + t * W * 1.6 - W * 0.6;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + C * 1.2, y);
      g.stroke();
    }
  } else if (ev.what === 'lightning') {
    if (t > 0.35 && t < 0.5) {
      g.globalAlpha = 0.7;
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, W, H);
    }
  } else if (ev.what === 'sun') {
    g.fillStyle = 'rgba(255,220,90,0.25)';
    g.beginPath();
    g.arc(W / 2, H * 0.28, C * (1.2 + t * 1.5), 0, Math.PI * 2);
    g.fill();
  } else if (ev.what === 'wildfire') {
    for (let k = 0; k < 7; k++) drawSprite(g, 'fire', k * C, H - C * 0.6 - Math.abs(Math.sin(t * 9 + k)) * C * 0.2, C * 0.8, a);
  }
  g.restore();
}

// --- проигрывание

// Возвращает функцию отмены; done() вызывается в конце (или сразу после отмены).
export function playSteps(steps, { g, C, dpr, uiFor, lang, speed, onCaption, done }) {
  let cancelled = false;
  let i = 0;
  let cur = null;
  let start = 0;
  const next = () => {
    while (i < steps.length) {
      const p = prepareStep(g, steps[i++], C, dpr, uiFor, lang);
      if (p) return p;
    }
    return null;
  };
  const frame = (now) => {
    if (cancelled) return;
    if (!cur) {
      cur = next();
      if (!cur) {
        done();
        return;
      }
      start = now;
      if (cur.caption) onCaption(cur.caption);
    }
    const t = Math.min(1, (now - start) / (cur.ms / speed));
    if (cur.draw) cur.draw(t);
    if (t >= 1) cur = null;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  return () => {
    if (cancelled) return;
    cancelled = true;
    done();
  };
}

