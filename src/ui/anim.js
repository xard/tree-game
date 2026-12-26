// Анимация хода (решения владельца 07.12.2026): ход проигрывается по шагам — рост, раздача,
// каждое существо, каждый дебаф, погода, конец хода. Шаг = разница двух снимков поля:
// кто переместился, кто ушёл или упал, кто появился, какие клетки пропали или выросли.
// Второй круг (07.12.2026): уход и приход — по виду существа (летит, идёт, ползёт), действия —
// движением (змея бросается, бобр грызёт, птица клюёт, орёл уносит), бобр ест куст, белка носит
// орехи, огонь горит, погода идёт медленнее. Подпись шага — строка журнала. Нажатие на поле — к концу хода.

import { eventText } from '../i18n.js';
import { iconOf } from './log.js';
import {
  COLS, boardH, drawBoard, drawFire, drawFacing, drawSprite, entPlacements, posRect, spriteSize, LEAF_SEASON, GROUND, pondLevel, drawPond,
} from './render.js';
import { seasonOf } from '../engine/cards.js';
import { hasArt } from './art.js';
import { MEETINGS, dropsComing } from '../engine/engine.js';
import { bossScene, drawDrops } from './anim-boss.js';

const TRUNK_COL = 3;

// --- подготовка шагов

// frames: [{ s: состояние без журнала, n: длина журнала }], log — журнал итогового состояния.
export function buildSteps(frames, log) {
  const steps = [];
  for (let i = 1; i < frames.length; i++) {
    const prev = frames[i - 1];
    const cur = frames[i];
    steps.push({ prev: prev.s, cur: cur.s, events: log.slice(prev.n, cur.n) });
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
  x: (TRUNK_COL + (side === 'L' ? -(k + 1) : k + 1)) * C, y: (GROUND - 1 - i) * C, w: C, h: C,
});
const trunkRect = (C, i) => ({ x: TRUNK_COL * C, y: (GROUND - 1 - i) * C, w: C, h: C });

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
  const nutsChanged = [];
  for (const [id, i0] of ti0) {
    if (!ti1.has(id)) continue;
    const i1 = ti1.get(id);
    const t0 = prev.trunk[i0];
    const t1 = cur.trunk[i1];
    if (t0.bark && !t1.bark) barkGone.push(i0);
    if (!t0.bark && t1.bark) barkNew.push(i1);
    if (!t0.hollow && t1.hollow) barkNew.push(i1);
    if (t0.hollow && t1.hollow && t0.hollow.nuts !== t1.hollow.nuts) nutsChanged.push(i1);
  }
  const weather = events.find((e) => e.type === 'weather');
  const changes = moved.length + removed.length + added.length + lostTrunk.length + grownTrunk.length
    + lostBranch.length + grownBranch.length + leafGone.length + leafNew.length + barkGone.length + barkNew.length
    + nutsChanged.length;
  return {
    pp, cp, moved, removed, added, lostTrunk, grownTrunk, lostBranch, grownBranch, sink, leafGone, leafNew,
    barkGone, barkNew, nutsChanged, weather, changes,
  };
}

// --- виды движения

export const FLYERS = new Set(['bird', 'woodpecker', 'bee', 'cuckoo', 'eagle', 'butterfly', 'chick', 'crow', 'crowChick', 'eagleChick', 'owl']);
const WALKERS = new Set(['beaver', 'bear', 'moose', 'hedgehog', 'vole', 'bossBear', 'fox', 'boar']);
const CRAWLERS = new Set(['beetle', 'caterpillarGreen', 'caterpillarBlack', 'leafBeetle']);
export const LIVING_T = new Set([...FLYERS, ...WALKERS, ...CRAWLERS, 'snake', 'squirrel']);
// съеден тем, кто указан в причине
const EATEN = new Set(['snake', 'bird', 'woodpecker', 'cuckoo', 'chick', 'caterpillar', 'hedgehog', 'moose', 'vole', 'crow', 'owl']);
// превращается на месте
const MORPH = new Set(['hatch', 'grow', 'grows', 'metamorph', 'bushPlanted']);
// какие события делают «появление на месте», а не приход издалека
const POP_EVENTS = new Set(['birdHatched', 'chickHatched', 'metamorph', 'chickGrows', 'beeAppears', 'hiveAppears', 'chickOut', 'birdLaysEgg', 'appleGrows']);
// действия: кто их делает — в поле by
const CHEW = { beaverGnaws: 'wood', beaverEatsBush: 'leaf', mooseEatsBush: 'leaf', squirrelEatsFungus: 'wood', beetleEats: 'wood', hungryBites: 'wood', caterpillarEats: 'leaf', bearEatsHoney: 'honey', mooseBark: 'wood', mooseNuts: 'nut',
  voleGnaws: 'wood', voleEatsNuts: 'nut', fungusRots: 'wood', // 8-й круг
  leafBeetleEats: 'leaf', bearHive: 'honey' }; // 22.12.2026
const LUNGE = new Set(['snakeBites', 'snakeEatsEgg', 'birdEats', 'woodpeckerEats', 'hedgehogEats', 'hedgehogChases', 'crowSteals', 'crowBreaks', 'cuckooEatsNut', 'owlEats', 'crowTakesApple']);
// долбит клювом: несколько быстрых ударов в ствол, летят щепки (18.12.2026)
const PECK = new Set(['hollowMade']);
// 18.12.2026: пчела кружит над цветком (опыляет), птица вьёт гнездо — подпрыгивает, летят веточки
const BUZZ = new Set(['pollinate', 'beeScaresBush']);
const WEAVE = new Set(['nestBuilt']);
const CHIPS = { wood: ['#8a5a2b', '#c89b5a'], leaf: ['#4f9a3a', '#9ccc65'], honey: ['#f2c14e', '#e0a800'], nut: ['#7a4a1e', '#b07a3a'],
  silk: ['#f6f0dc', '#e6c98a'], light: ['#fff3a0', '#f4c430'] }; // 18.12.2026: шёлк кокона, искры света от бабочки

const HIT = new Set([
  'beaverGnaws', 'beetleEats', 'caterpillarEats', 'hungryBites', 'burn', 'snakeBites', 'bearSweeps', 'beaverEatsBush',
  'woodpeckerEats', 'birdEats', 'snakeEatsEgg', 'bearEatsHoney', 'mooseBark', 'mooseNuts', 'hedgehogEats', 'fireBranches', 'lightningBranch', 'trunkLost', 'branchCellLost',
  'fungusRots', 'crowBreaks', 'crowTearsLeaves', 'crowSteals', 'voleGnaws', 'voleEatsNuts', 'lightningTop', 'cuckooEatsNut', 'owlEats', 'leafBeetleEats', 'bearHive',
  'bossWood', 'bossBreak', 'bossBark', 'bossHive',
]);

// Как уходит с поля: по причине и по виду.
function leaveKind(it, ev) {
  if (!ev) return it.boss && LIVING_T.has(it.type) ? 'leave' : 'fade';
  if (ev.via === 'eaten') return 'eaten';
  if (ev.via === 'trunk' || ev.via === 'branch' || ev.via === 'bush') return 'fall';
  const c = ev.cause;
  if (c === 'wind') return 'blown';
  if (c === 'trampled') return 'trampled';
  if (c === 'downpour') return 'washed';
  if (c === 'flood') return 'flood';
  if (c === 'driven') return LIVING_T.has(it.type) ? 'leave' : 'fade';
  if (c === 'eagle') return ev.carried ? 'carried' : 'leave';
  if (c === 'bear' || c === 'fire' || c === 'lightning' || c === 'thunder' && !LIVING_T.has(it.type)) return 'fall';
  if (c === 'cuckoo' && LIVING_T.has(it.type)) return 'leave'; // белку прогнали
  if (EATEN.has(c)) return 'eaten';
  if (MORPH.has(c) || c === 'hive') return 'morph'; // 22.12.2026: пчела в дупле становится ульем
  return LIVING_T.has(it.type) ? 'leave' : 'fade';
}

export const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (t) => Math.max(0, Math.min(1, t));

// Путь ухода существа к краю поля: летит вверх, идёт по земле, ползёт, уползает.
export function leavePath(it, t, W, C) {
  const dir = it.x + it.size / 2 < W / 2 ? -1 : 1;
  const edge = dir < 0 ? -it.size : W;
  const gy = GROUND * C + C - it.size; // земля
  const ty = it.type;
  if (FLYERS.has(ty)) {
    const e = ease(t);
    return { dir, x: lerp(it.x, edge, e), y: lerp(it.y, -it.size, e * e) - Math.abs(Math.sin(t * Math.PI * 8)) * C * 0.08, a: 1 };
  }
  const onGround = it.y >= gy - 1;
  const drop = onGround ? 0 : 0.35;
  if (t < drop) {
    const k = ease(t / drop);
    const arc = ty === 'squirrel' ? -Math.sin(k * Math.PI) * C * 0.6 : 0;
    return { dir, x: it.x, y: lerp(it.y, gy, k) + arc, a: 1 };
  }
  const k = (t - drop) / (1 - drop || 1);
  const y0 = onGround ? it.y : gy;
  if (CRAWLERS.has(ty)) return { dir, x: lerp(it.x, it.x + dir * W * 0.45, k), y: y0 - Math.abs(Math.sin(k * Math.PI * 4)) * C * 0.04, a: 1 - k };
  if (ty === 'snake') return { dir, x: lerp(it.x, edge, ease(k)), y: y0 + Math.sin(k * Math.PI * 6) * C * 0.06, a: 1 };
  return { dir, x: lerp(it.x, edge, ease(k)), y: y0 - Math.abs(Math.sin(k * Math.PI * 6)) * C * 0.1, a: 1 };
}

// Путь прихода: летит с неба, идёт по земле от края и лезет вверх по стволу.
export function arrivePath(it, t, W, C) {
  const dir = it.x + it.size / 2 < W / 2 ? -1 : 1;
  const edge = dir < 0 ? -it.size : W;
  const gy = GROUND * C + C - it.size;
  if (FLYERS.has(it.type)) {
    const e = ease(t);
    return { dir: -dir, x: lerp(edge, it.x, e), y: lerp(-it.size, it.y, Math.sqrt(e)) - Math.abs(Math.sin(t * Math.PI * 8)) * C * 0.08 * (1 - e) };
  }
  const wig = (k) => (it.type === 'snake' ? Math.sin(k * Math.PI * 6) * C * 0.06 : -Math.abs(Math.sin(k * Math.PI * 6)) * C * 0.08);
  if (it.y >= gy - 1) return { dir: -dir, x: lerp(edge, it.x, ease(t)), y: it.y + wig(t) };
  // по земле к стволу, потом вверх
  const tx = TRUNK_COL * C + (C - it.size) / 2;
  if (t < 0.5) {
    const k = t / 0.5;
    return { dir: -dir, x: lerp(edge, tx, ease(k)), y: gy + wig(k) };
  }
  const k = ease((t - 0.5) / 0.5);
  return { dir: it.x < tx - 1 ? -1 : it.x > tx + 1 ? 1 : -dir, x: lerp(tx, it.x, k), y: lerp(gy, it.y, k) };
}

// --- отрисовка шага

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
  if (e.type === 'beaverEatsBush' || e.type === 'mooseEatsBush') {
    const bush = [...d.pp.values()].find((x) => x.type === 'bush');
    return bush ? { x: bush.x, y: bush.y, w: C, h: C } : null;
  }
  if (e.type === 'lightningBranch' && e.pos) {
    const r = posRect(e.pos, C);
    return r ? { ...r, x: r.x + (e.side === 'L' ? -C : C) } : null;
  }
  return e.pos ? posRect(e.pos, C) : null;
}

// висящая гусеница спускается на нитке и покачивается (18.12.2026)
function hangDraw(g, it, k) {
  k = clamp(k);
  const drop = (1 - ease(k)) * it.size * 0.5;
  const sway = Math.sin(k * Math.PI * 3) * it.size * 0.08 * (1 - k);
  g.save();
  g.beginPath();
  g.rect(it.x - it.size, it.y, it.size * 3, it.size * 2);
  g.clip();
  drawSprite(g, it.sprite, it.x + sway, it.y - drop, it.size);
  g.restore();
}

// щепки, листики, капли мёда — разлетаются от центра и падают
export function chips(g, cx, cy, t, C, kind, seed = 0) {
  const [c1, c2] = CHIPS[kind] || CHIPS.wood;
  const sz = Math.max(2, Math.round(C / 12));
  for (let k = 0; k < 10; k++) {
    const ph = (t * 3 + k / 10 + seed) % 1;
    const ang = (k * 2.39996 + seed * 7) % (Math.PI * 2);
    const sp = C * (0.25 + ((k * 37) % 10) / 25);
    g.globalAlpha = Math.max(0, 1 - ph);
    g.fillStyle = k % 2 ? c1 : c2;
    g.fillRect(cx + Math.cos(ang) * sp * ph, cy + Math.sin(ang) * sp * ph * 0.6 + ph * ph * C * 0.5, sz, sz);
  }
  g.globalAlpha = 1;
}

function bolt(g, x0, x1, y1, C, a) {
  g.save();
  g.globalAlpha = a;
  g.strokeStyle = '#fff6a8';
  g.lineWidth = Math.max(2, C / 10);
  g.beginPath();
  g.moveTo(x0, 0);
  const n = 6;
  for (let k = 1; k <= n; k++) {
    const x = lerp(x0, x1, k / n) + (k < n ? (k % 2 ? 1 : -1) * C * 0.3 : 0);
    g.lineTo(x, (y1 * k) / n);
  }
  g.stroke();
  g.strokeStyle = '#ffffff';
  g.lineWidth = Math.max(1, C / 24);
  g.stroke();
  g.restore();
}

// 23.12.2026 (владелец: «птицы, когда летят, не машут крыльями»): в полёте кадры крыльев меняются быстро,
// и любое существо смотрит туда, куда движется. Рисунки смотрят вправо; dir < 0 — зеркально.
const FLAP_SEQ = [1, 0, 2, 0]; // 1 — крылья вверх, 0 — сложены, 2 — вниз
function flapSprite(sprite, now) {
  let f = FLAP_SEQ[Math.floor(now / 70) % FLAP_SEQ.length];
  if (f && hasArt(`${sprite}~4`)) f += 2; // кадры 1–2 — птица сидит и шевелится, 3–4 — раскрытое крыло в полёте
  return f && hasArt(`${sprite}~${f}`) ? `${sprite}~${f}` : sprite;
}
export function drawMover(g, it, now, dir, x, y, size, alpha = 1) {
  const sp = FLYERS.has(it.type) ? flapSprite(it.sprite || it.type, now) : it.type === 'bossBear' ? `bossBear~${1 + (Math.floor(now / 160) % 2)}` : it.sprite || it.type;
  drawFacing(g, sp, x, y, size, alpha, dir < 0);
}

// шаг без движения (только подпись): поле всё равно живёт
function stillDraw(g, s, C, uiFor) {
  let painted = -1;
  return (t, now) => {
    if (painted >= 0 && now - painted < REPAINT_MS) return;
    painted = now;
    drawBoard(g, s, C, uiFor(s, now));
  };
}

// Готовит шаг: картинки «до» и «после», подложку, список эффектов. Возвращает draw(t, now) и длительность.
function prepareStep(g, step, C, dpr, uiFor, lang) {
  const waitLabel = uiFor(step.cur).waitLabel;
  const d = diff(g, step, C, waitLabel);
  const caption = step.events.map((e) => eventText(lang, e)).filter(Boolean).slice(0, 2).join(' · ');
  const hits = step.events.filter((e) => HIT.has(e.type)).map((e) => ({ e, r: hitRect(e, d, C) })).filter((h) => h.r);
  const fire = step.cur.fx.wildfire || step.cur.fx.fireRing || step.prev.fx.wildfire;
  const visiting = step.events.some((e) => e.type === 'debuffBack' && e.what && e.what !== 'hurricane');
  const W = COLS * C;
  const H = boardH(C);
  // 26.12.2026: супер-дебафы, пруд и капли силы
  const boss = bossScene(step, d, C, W);
  const lv0 = pondLevel(step.prev);
  const lv1 = pondLevel(step.cur);
  const drops = dropMoves(step, d, C, boss);
  if (!d.changes && !d.weather && !hits.length && !visiting && !boss && lv0 === lv1 && !drops.length) {
    if (!caption) return null;
    const show = step.events.some((e) => ['growBlocked', 'fireOut', 'frozen', 'extraMoves', 'nut', 'hurricane', 'wolfHowls', 'voleGnaws', 'debuffSwap', 'dark', 'applesRot', 'applesBlown', 'fungusDies', 'iceStarts', 'thawNoGrow', 'nutsBlown', 'bearBlown', 'noForce', 'flooded', 'reveal', 'force'].includes(e.type));
    if (!show) return null;
    const scene = step.events.some((e) => e.type === 'wolfHowls' || e.type === 'hurricane' || (e.type === 'dark' && e.lost));
    if (!fire && !scene) return { caption, ms: TURN_PH.has(step.cur.ph) ? 900 : 1200, hold: 0, draw: stillDraw(g, step.cur, C, uiFor) };
  }
  const small = spriteSize(g, C / 2);
  const isWeather = !!d.weather;
  const pop = step.events.some((e) => POP_EVENTS.has(e.type));
  // сыгранная карта уже прилетела на своё место — рисуется сразу целиком, а не появляется второй раз
  const played = step.events.some((e) => e.type === 'play');

  // сыграли кору, лист, ветку: карта прилетела — сразу готовый вид, без исчезновения и роста заново
  if (played && !drops.length && !boss && !d.removed.length && !d.moved.length && !isWeather && !hits.length && !step.events.some((e) => e.by)) {
    return { caption, ms: 450, hold: 0, draw: stillDraw(g, step.cur, C, uiFor) };
  }

  // действующие лица
  const actors = new Map();
  for (const e of step.events) {
    if (!e.by || actors.has(e.by)) continue;
    const a = d.pp.get(e.by) || d.cp.get(e.by);
    if (!a || d.added.some((x) => x.it.id === e.by)) continue;
    const kind = CHEW[e.type] ? 'chew' : PECK.has(e.type) ? 'peck' : BUZZ.has(e.type) ? 'buzz' : WEAVE.has(e.type) ? 'weave' : LUNGE.has(e.type) ? 'lunge' : e.type === 'nut' ? 'nut' : null;
    if (!kind) continue;
    const prey = e.who ? d.pp.get(e.who) : null; // бросок — на саму жертву, а не на клетку (14-й круг)
    actors.set(e.by, { e, kind, a, b: d.cp.get(e.by) || null, target: prey ? { x: prey.x, y: prey.y, w: prey.size, h: prey.size } : hitRect(e, d, C) });
  }
  // цель броска — первая съеденная этим существом жертва (её место «до»)
  for (const ac of actors.values()) {
    if (ac.kind !== 'lunge') continue;
    const victim = d.removed.find((x) => x.ev && EATEN.has(x.ev.cause) && x.ev.cause === ac.a.type && (ac.a.type === 'owl' || Math.abs(x.it.y - ac.a.y) < C * 3));
    ac.victim = victim ? victim.it : null;
  }
  const eagle = step.events.find((e) => e.type === 'eagleTakes');
  if (eagle) for (const x of d.removed) if (x.ev && x.ev.cause === 'eagle') x.ev = { ...x.ev, carried: true };
  const nutFall = step.events.find((e) => e.type === 'nutsFall');
  const trample = step.events.some((e) => e.type === 'mooseTramples');
  // 18.12.2026: бабочка из кокона
  const bfEv = step.events.find((e) => e.type === 'butterflyOut' || e.type === 'butterflyOutFull' || e.type === 'butterflyDark');
  const butterflyKind = bfEv ? bfEv.what : null;
  const butterflyGain = bfEv ? bfEv.type === 'butterflyOut' : false;
  const lightWord = lang === 'en' ? 'light' : 'свет';
  const darks = step.events.filter((e) => e.type === 'dark' && e.lost);
  // волк: прибегает, воет, убегает; бобр убегает сразу, птицы — после воя
  const wolfEv = step.events.find((e) => e.type === 'wolfHowls');
  // ураган: вихрь проходит по полю слева направо и уносит листья
  const storm = step.events.find((e) => e.type === 'hurricane');
  // ворона-гостья (13-й круг): прилетает к краю ветки (или к ореху), клюёт и улетает — сама на поле не остаётся
  const crowEv = step.events.find((e) => e.type === 'crowBreaks' || e.type === 'crowTearsLeaves' || e.type === 'crowSteals' || e.type === 'crowTakesApple');
  // гости (13-й круг): звери, которые на поле не садятся — приходят, едят или поворачивают назад, уходят
  const visitors = [];
  const cellR = (col) => ({ x: col * C, y: GROUND * C, w: C, h: C });
  if (crowEv) visitors.push({ type: 'crow', r: hitRect(crowEv, d, C) || cellR(TRUNK_COL), mode: 'eat' });
  for (const ev of step.events) {
    if (ev.type === 'debuffBack' && ev.what && ev.what !== 'hurricane') {
      const still = ev.what === 'fungus';
      visitors.push({ type: ev.what, r: FLYERS.has(ev.what) ? { x: TRUNK_COL * C, y: (GROUND - 2) * C, w: C, h: C } : cellR(TRUNK_COL), mode: still ? 'fizzle' : 'back' });
    } else if (ev.type === 'eggsGone') visitors.push({ type: ev.what, r: cellR(1), mode: 'eat' });
    else if (ev.type === 'cuckooEatsNut') visitors.push({ type: 'cuckoo', r: hitRect(ev, d, C) || cellR(2), mode: 'eat' });
    else if (ev.type === 'foxVisits' || ev.type === 'boarDigs') visitors.push({ type: ev.type === 'foxVisits' ? 'fox' : 'boar', r: cellR(TRUNK_COL), mode: ev.n ? 'eat' : 'back' }); // tree-v33: лиса и кабан у корня
    else if (ev.type === 'cuckooStealsEgg') visitors.push({ type: 'cuckoo', r: hitRect(ev, d, C) || cellR(2), mode: 'eat' });
    else if (ev.type === 'wormsEaten') {
      const from = ev.by ? d.pp.get(ev.by) : null;
      visitors.push({ type: ev.what, r: cellR(COLS - 1), mode: 'eat', from: from || null, hideId: from ? from.id : null });
    }
  }
  const visitHide = new Set(visitors.map((v) => v.hideId).filter(Boolean));
  const visitEat = visitors.some((v) => v.mode === 'eat');

  const moved = d.moved.filter((m) => !actors.has(m.a.id));
  const hidePrev = new Set([...d.removed.map((x) => x.it.id), ...d.moved.map((x) => x.a.id), ...actors.keys(), ...visitHide, ...(boss ? boss.hide : [])]);
  const hideCur = new Set([...d.added.map((x) => x.it.id), ...d.moved.map((x) => x.b.id), ...actors.keys(), ...(boss ? boss.hide : [])]);
  // 23.12.2026 (владелец: «экран мерцает, остальные существа пропадают»): поле под анимацией живое — кадры
  // существ, прогноз и метки перерисовываются, пока шаг идёт, а не застывают и не исчезают
  const prevImg = offscreen(W, H, dpr);
  const curImg = offscreen(W, H, dpr);
  const bg = offscreen(W, H, dpr);
  const needBg = d.sink >= 0 || d.grownTrunk.length || d.grownBranch.length || d.leafNew.length;
  let painted = -1;
  // 26.12.2026: «до» и осевшее дерево рисуются без неба и земли — небо не рвётся, стоящие у корня не срезаются
  const sinking = d.sink >= 0;
  const onGround = (m) => [...m.values()].filter((it) => it.y + it.size > (GROUND + 0.3) * C).map((it) => it.id);
  const onTree = (m) => [...m.values()].filter((it) => it.y + it.size <= (GROUND + 0.3) * C).map((it) => it.id);
  const hidePrevTree = new Set([...hidePrev, ...onGround(d.pp)]);
  const hideCurTree = new Set([...hideCur, ...onGround(d.cp)]);
  const hideCurGround = new Set([...hideCur, ...onTree(d.cp)]);
  const ground = sinking ? offscreen(W, H, dpr) : null;
  const paint = (now) => {
    if (painted >= 0 && now - painted < REPAINT_MS) return;
    const first = painted < 0;
    painted = now;
    if (first || d.sink >= 0) drawBoard(prevImg.g, step.prev, C, { ...uiFor(step.prev, now), ghosts: [], hide: hidePrevTree, noFire: true, noFlood: true, noBg: true });
    if (sinking) {
      drawBoard(curImg.g, step.cur, C, { ...uiFor(step.cur, now), ghosts: [], hide: hideCurTree, noFire: true, noFlood: true, noBg: true });
      drawBoard(ground.g, step.cur, C, { ...uiFor(step.cur, now), hide: hideCurGround, noFire: true, noFlood: true, noBg: true, noTree: true });
    } else drawBoard(curImg.g, step.cur, C, { ...uiFor(step.cur, now), hide: hideCur, noFire: true, noFlood: true });
    if (first || needBg) drawBoard(bg.g, step.cur, C, { ...uiFor(step.cur, now), bgOnly: true });
  };

  // капля сначала долетает до места, потом клетка вырастает или вредитель уходит
  const dropFirst = drops.some((x) => x.kind !== 'gain');
  const skip = boss ? boss.hide : new Set();
  // две пчелы сделали улей на кусте: кружат над кустом, улей проступает, и только потом — капля
  const hiveBush = step.events.some((e) => e.type === 'hiveAppears' && e.bush) ? d.moved.find((m) => m.b.sprite === 'bushHive') : null;

  const draw = (t, now) => {
    paint(now);
    // погода: сначала знак погоды, потом её последствия
    const te = isWeather ? clamp((t - 0.3) / 0.6) : boss ? boss.te(t) : dropFirst ? clamp((t - 0.35) / 0.65) : t;
    const e = ease(te);
    g.clearRect(0, 0, W, H);
    // основа: поле «после»; если ствол осел — верх «до» съезжает вниз
    if (d.sink >= 0) {
      const n = d.lostTrunk.length;
      const yTop = (GROUND - 1 - d.sink) * C; // верх потерянной клетки
      blit(g, bg.c, dpr, { x: 0, y: 0, w: W, h: H });
      blit(g, curImg.c, dpr, { x: 0, y: yTop + C, w: W, h: H - yTop - C });
      blit(g, prevImg.c, dpr, { x: 0, y: 0, w: W, h: yTop - (n - 1) * C }, 0, e * C * n);
      blit(g, ground.c, dpr, { x: 0, y: 0, w: W, h: H });
    } else {
      blit(g, curImg.c, dpr, { x: 0, y: 0, w: W, h: H });
    }
    // огонь горит
    const fs = te < 0.5 && d.sink >= 0 ? step.prev : step.cur;
    if (fs.fx.wildfire && fs.trunk.length) drawFire(g, TRUNK_COL * C, (GROUND - 1) * C, C, now);
    if (fs.fx.fireRing) {
      drawFire(g, 0, GROUND * C, C, now, 0.9);
      drawFire(g, (COLS - 1) * C, GROUND * C, C, now + 333, 0.9);
    }
    // выросшее: ствол растёт снизу вверх, ветка вытягивается от ствола, лист и кора проявляются
    for (const i of d.grownTrunk) {
      const r = trunkRect(C, i);
      blit(g, bg.c, dpr, { x: r.x, y: r.y, w: C, h: C * (1 - e) });
    }
    for (const v of d.grownBranch) {
      const r = branchRect(C, v);
      const w = C * (1 - e);
      blit(g, bg.c, dpr, { x: v.side === 'L' ? r.x : r.x + C - w, y: r.y, w, h: C });
    }
    for (const v of d.leafNew) {
      const r = branchRect(C, v);
      const half = { x: r.x, y: r.y + (v.slot === 'leafTop' ? 0 : C / 2), w: C, h: C / 2 };
      blit(g, bg.c, dpr, half, half.x, half.y, 1 - e);
      blit(g, prevImg.c, dpr, half, half.x, half.y, (1 - e) * 0.9);
    }
    for (const i of d.barkNew) {
      // кора обхватывает ствол: открывается от краёв к середине
      const r = trunkRect(C, i);
      const w = (C / 2) * (1 - e);
      blit(g, prevImg.c, dpr, { x: r.x + C / 2 - w, y: r.y, w: w * 2, h: C });
    }
    // орехи в дупле: новый орех появляется, когда белка вернулась
    // (когда орехи падают, в дупле их уже нет — падающие рисуются отдельно)
    for (const i of d.nutsChanged) {
      if (t < 0.85 && !nutFall) blit(g, prevImg.c, dpr, trunkRect(C, i));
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
      const eb = crowEv ? ease(clamp((te - 0.5) / 0.45)) : e; // при вороне клетка падает после клевка
      g.save();
      g.globalAlpha = Math.max(0, 1 - eb);
      g.translate(r.x + C / 2, r.y + C / 2 + eb * eb * C * 2.2);
      g.rotate((v.side === 'L' ? -1 : 1) * eb * 0.9);
      // основание ветки нарисовано на клетке ствола — отваливается вместе с веткой, без просвета
      const st = v.k === 0 && !d.lostTrunk.includes(v.i) ? C * 0.19 : 0;
      const x0 = v.side === 'L' ? 0 : -st;
      g.drawImage(prevImg.c, (r.x + x0) * dpr, r.y * dpr, (C + st) * dpr, C * dpr, x0 - C / 2, -C / 2, C + st, C);
      g.restore();
    }
    // опавшие листья — кружатся вниз (ветер уносит в сторону)
    const windy = (d.weather && d.weather.what === 'wind') || !!storm;
    const leafSs = LEAF_SEASON[seasonOf(Math.min(step.prev.turn, 32))];
    if (!boss || !boss.ownLeaves) for (const v of d.leafGone) {
      const r = branchRect(C, v);
      const ln = v.slot + leafSs;
      const sway = Math.sin(e * Math.PI * 3) * C * 0.25;
      if (windy) drawSprite(g, ln, r.x + e * C * 4, r.y - Math.sin(e * Math.PI) * C * 0.6, C, Math.max(0, 1 - e));
      else drawSprite(g, ln, r.x + sway, r.y + e * C * 1.8, C, Math.max(0, 1 - e));
    }
    for (const i of d.barkGone) {
      const r = trunkRect(C, i);
      drawSprite(g, `trunkBark${i + 1}`, r.x + Math.sin(e * 30) * C * 0.04, r.y + e * C * 0.3, C, Math.max(0, 1 - e));
    }
    // переместившиеся — прыжок (летуны — с взмахами)
    for (const { a, b } of moved) {
      if (skip.has(a.id)) continue;
      if (hiveBush && hiveBush.b === b) {
        const k = ease(clamp((t - 0.25) / 0.35));
        drawSprite(g, a.sprite, a.x, a.y, a.size);
        if (k > 0) drawSprite(g, b.sprite, b.x, b.y, b.size, k);
        const out = clamp((t - 0.5) / 0.2); // улей готов — пчёлы залетают внутрь
        if (out < 1) for (let i = 0; i < 2; i++) {
          const an = now / 170 + i * Math.PI;
          const rr = C * 0.5 * (1 - out);
          const sz = C * 0.45 * (1 - out * 0.5);
          drawMover(g, { type: 'bee' }, now, Math.sin(an) > 0 ? -1 : 1, b.x + b.size / 2 + Math.cos(an) * rr - sz / 2, b.y + b.size * 0.35 + Math.sin(an) * rr * 0.6 - sz / 2, sz);
        }
        continue;
      }
      if (a.x === b.x && a.y === b.y && a.size === b.size && a.type === 'bush') {
        // куст объеден — стоит на месте, меняется только вид
        drawSprite(g, a.sprite, a.x, a.y, a.size, 1 - e);
        drawSprite(g, b.sprite, b.x, b.y, b.size);
        continue;
      }
      if (b.sprite === 'cocoon' && a.sprite !== 'cocoon') {
        // 18.12.2026: гусеница заворачивается в кокон — шёлк обматывает её сверху вниз
        const k = clamp((te - 0.15) / 0.7);
        drawSprite(g, a.sprite, a.x + Math.sin(te * Math.PI * 8) * C * 0.03 * (1 - k), a.y, a.size);
        if (k > 0) {
          g.save();
          g.beginPath();
          g.rect(b.x, b.y, b.size, b.size * k);
          g.clip();
          drawSprite(g, b.sprite, b.x, b.y, b.size);
          g.restore();
        }
        if (te < 0.9) chips(g, b.x + b.size / 2, b.y + b.size * (0.2 + k * 0.6), (te * 2) % 1, C * 0.35, 'silk', 6);
        continue;
      }
      if (b.sprite.endsWith('Hang') && !a.sprite.endsWith('Hang')) {
        // гусеница ползёт к ветке и спускается на нитке
        if (te < 0.7) drawSprite(g, a.sprite, lerp(a.x, b.x, ease(te / 0.7)), lerp(a.y, b.y - b.size * 0.5, ease(te / 0.7)), lerp(a.size, b.size, te / 0.7));
        else hangDraw(g, b, (te - 0.7) / 0.3);
        continue;
      }
      if (sinking && Math.abs(a.x - b.x) < 1 && Math.abs(b.y - a.y - C * d.lostTrunk.length) < 2 && a.sprite === b.sprite) {
        // ствол осел: сидящий опускается вместе с ним, а не подпрыгивает
        drawFacing(g, a.sprite, b.x, lerp(a.y, b.y, e), a.size, 1, a.flip);
        continue;
      }
      const fly = FLYERS.has(a.type);
      const hop = -Math.sin(Math.PI * e) * C * (fly ? 0.5 : 0.3) - (fly ? Math.abs(Math.sin(te * Math.PI * 8)) * C * 0.06 : 0);
      drawMover(g, a, now, Math.abs(b.x - a.x) > 1 ? b.x - a.x : a.flip ? -1 : 1, lerp(a.x, b.x, e), lerp(a.y, b.y, e) + hop, lerp(a.size, b.size, e));
    }
    // орёл: пикирует сверху на добычу и уносит её
    let eaglePos = null;
    if (eagle) {
      const prey = d.removed.find((x) => x.ev && x.ev.cause === 'eagle');
      const px = prey ? prey.it.x + prey.it.size / 2 - C / 2 : W / 2;
      const py = prey ? prey.it.y - C * 0.4 : 3 * C;
      if (te < 0.45) {
        const k = ease(te / 0.45);
        eaglePos = { x: lerp(px - C * 2, px, k), y: lerp(-C, py, k) };
      } else {
        const k = ease((te - 0.45) / 0.55);
        eaglePos = { x: lerp(px, W + C, k), y: lerp(py, -C, k) - Math.abs(Math.sin(k * Math.PI * 6)) * C * 0.1 };
      }
    }
    // ушедшие
    for (const { it, ev } of d.removed) {
      if (skip.has(it.id)) continue; // его рисует сцена супер-дебафа
      if (hiveBush && ev && ev.cause === 'hive') continue; // пчела кружит над кустом — нарисована выше
      if (visitHide.has(it.id)) continue; // его рисует сцена гостя
      if (actors.get(it.id)?.kind === 'peck') {
        // дятел сначала долбит (рисует блок «действия»), потом улетает
        if (te >= 0.6) {
          const p = leavePath(it, clamp((te - 0.6) / 0.4), W, C);
          drawMover(g, it, now, p.dir, p.x, p.y, it.size, p.a);
        }
        continue;
      }
      if (ev && ev.cause === 'butterfly') {
        // 18.12.2026: кокон дрожит и лопается, вылетает бабочка, искры света, «+1»
        if (te < 0.4) drawSprite(g, it.sprite, it.x + Math.sin(te * Math.PI * 14) * C * 0.04, it.y, it.size, te < 0.3 ? 1 : 1 - (te - 0.3) / 0.1);
        if (te >= 0.3) {
          const k = (te - 0.3) / 0.7;
          const bx = it.x + Math.sin(k * Math.PI * 3) * C * 0.5 + k * k * C * 2.5;
          const by = it.y + it.size * 0.2 - k * (it.y + C * 1.2);
          const flap = 0.25 + 0.75 * Math.abs(Math.cos(te * Math.PI * 9));
          const bs = C * 0.6;
          g.save();
          g.translate(bx + bs / 2, by + bs / 2);
          g.scale(flap, 1);
          drawSprite(g, butterflyKind === 'caterpillarBlack' ? 'butterflyBlack' : 'butterflyGreen', -bs / 2, -bs / 2, bs);
          g.restore();
          if (k < 0.6) chips(g, it.x + it.size / 2, it.y + it.size * 0.3, k / 0.6, C * 0.7, 'light', 2);
          if (butterflyGain && k < 0.9) {
            g.globalAlpha = Math.max(0, 1 - k / 0.9);
            g.font = `bold ${Math.max(12, Math.floor(C * 0.4))}px monospace`;
            g.textAlign = 'center';
            g.textBaseline = 'middle';
            g.lineWidth = 3;
            g.strokeStyle = '#5a3d00';
            g.fillStyle = '#ffe14d';
            const tx = it.x + it.size / 2;
            const ty = it.y - k * C * 0.8;
            g.strokeText(`+1 ${lightWord}`, tx, ty);
            g.fillText(`+1 ${lightWord}`, tx, ty);
            g.globalAlpha = 1;
            g.textAlign = 'start';
          }
        }
        continue;
      }
      const kind = leaveKind(it, ev);
      if (visitEat && (kind === 'eaten' || kind === 'fade')) {
        // съеденное гостем пропадает, когда гость до него добрался
        const k = clamp((te - 0.4) / 0.25);
        const sz = it.size * (1 - k * 0.9);
        drawSprite(g, it.sprite, it.x + (it.size - sz) / 2, it.y + (it.size - sz) / 2, sz, Math.max(0, 1 - k));
        continue;
      }
      if (ev && (ev.cause === 'wolf' || ev.cause === 'wolfChase')) {
        // убегают от волка: бобр — когда волк подбежал, птицы — когда он завыл
        const k = ev.cause === 'wolf' ? clamp((te - 0.45) / 0.5) : clamp((te - 0.2) / 0.5);
        const p = leavePath(it, k, W, C);
        drawMover(g, it, now, p.dir, p.x, p.y, it.size, p.a);
        continue;
      }
      const a = Math.max(0, 1 - e);
      if (it.type === 'worm' && kind === 'fade') {
        // черви сделали своё дело и уползли в землю (13-й круг)
        g.save();
        g.beginPath();
        g.rect(it.x - it.size, it.y - it.size, it.size * 3, it.size * 1.85);
        g.clip();
        drawSprite(g, it.sprite, it.x, it.y + ease(e) * it.size * 0.8, it.size);
        g.restore();
        continue;
      }
      if (kind === 'trampled') {
        // растоптан: сплющивается к земле (если лось только пришёл — когда он затопал), летят травинки
        const k = trample && d.added.some((x) => x.it.type === 'moose') ? ease(clamp((te - 0.6) / 0.4)) : e;
        const hh = it.size * (1 - k * 0.85);
        drawSprite(g, it.sprite, it.x - it.size * k * 0.1, it.y + it.size - hh, it.size * (1 + k * 0.2), Math.max(0, 1 - k * k));
        if (k > 0 && k < 1) chips(g, it.x + it.size / 2, it.y + it.size * 0.7, k, C * 0.6, 'leaf', 5);
        continue;
      }
      if (kind === 'flood') {
        // вода поднимает и уносит влево, покачивая
        const up = Math.min(1, te * 2) * C * 0.4;
        drawFacing(g, it.sprite, it.x - e * (it.x + it.size), it.y - up + Math.sin(te * 14) * C * 0.06, it.size, 1, true);
        continue;
      }
      if (kind === 'blown') drawSprite(g, it.sprite, it.x + e * C * 4, it.y - Math.sin(e * Math.PI) * C * 0.6, it.size, a);
      else if (kind === 'washed') drawSprite(g, it.sprite, it.x + Math.sin(e * 9) * C * 0.1, it.y + e * e * (H - it.y), it.size, a);
      else if (kind === 'carried') {
        if (te < 0.45 || !eaglePos) drawSprite(g, it.sprite, it.x, it.y, it.size);
        else drawSprite(g, it.sprite, eaglePos.x + (C - it.size) / 2, eaglePos.y + C * 0.55, it.size);
      } else if (kind === 'eaten') {
        // съеденный исчезает, когда до него добрался тот, кто ест
        const eater = [...actors.values()].find((ac) => ac.victim && ac.victim.id === it.id);
        // съеденный куст держится, пока бобр догрызает, и пропадает во второй половине шага
        const k = eater ? clamp((te - 0.4) / 0.35) : ev && ev.via === 'eaten' ? clamp((te - 0.5) / 0.4) : e;
        const sz = it.size * (1 - k * 0.9);
        drawSprite(g, it.sprite, it.x + (it.size - sz) / 2, it.y + (it.size - sz) / 2, sz, Math.max(0, 1 - k));
      } else if (kind === 'morph' || kind === 'fade') {
        const sz = it.size * (1 - e * 0.5);
        drawSprite(g, it.sprite, it.x + (it.size - sz) / 2, it.y + (it.size - sz) / 2, sz, a);
      } else if (kind === 'leave') {
        const p = leavePath(it, te, W, C);
        drawMover(g, it, now, p.dir, p.x, p.y, it.size, p.a);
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
    if (eaglePos) drawMover(g, { type: 'eagle' }, now, 1, eaglePos.x, eaglePos.y, C);
    // появившиеся
    for (const { it } of d.added) {
      if (skip.has(it.id)) continue;
      if (played) {
        drawFacing(g, it.sprite, it.x, it.y, it.size, 1, it.flip);
        continue;
      }
      if (it.type === 'nutsFallen' && nutFall) {
        // орехи падают из дупла на корень и подпрыгивают
        const r = posRect(nutFall.pos, C) || { x: TRUNK_COL * C, y: (GROUND - 1) * C };
        const k = clamp(te / 0.7);
        const bounce = te > 0.7 ? -Math.abs(Math.sin(((te - 0.7) / 0.3) * Math.PI)) * C * 0.25 : 0;
        const x = lerp(r.x + C / 2, it.x, k);
        const y = lerp(r.y + C / 2, it.y, k * k) + bounce;
        drawSprite(g, 'nut', x, y, it.size);
        drawSprite(g, 'nut', x + (it.twin || 0), y, it.size);
      } else if (it.type === 'bush') {
        // куст вырастает из земли
        const hh = it.size * e;
        if (hh > 0) {
          g.save();
          g.beginPath();
          g.rect(it.x, it.y + it.size - hh, it.size, hh);
          g.clip();
          drawSprite(g, it.sprite, it.x, it.y, it.size);
          g.restore();
        }
      } else if (it.sprite.endsWith('Hang') && !pop) {
        // пришла и подвесилась: доползла по земле до ствола, по ветке — и спустилась на нитке (18.12.2026)
        if (te < 0.7) {
          const p = arrivePath({ ...it, sprite: it.type }, te / 0.7, W, C);
          drawMover(g, { type: it.type }, now, p.dir, p.x, p.y, it.size);
        } else hangDraw(g, it, (te - 0.7) / 0.3);
      } else if (LIVING_T.has(it.type) && !pop) {
        // лось пришёл и топчет траву: подошёл, потом топает на месте (18.12.2026)
        const stomp = it.type === 'moose' && trample;
        const p = arrivePath(it, stomp ? clamp(te / 0.6) : te, W, C);
        const hop = stomp && te > 0.6 ? Math.abs(Math.sin(((te - 0.6) / 0.4) * Math.PI * 3)) * C * 0.15 : 0;
        drawMover(g, it, now, p.dir, p.x, p.y - hop, it.size);
      } else {
        const sz = it.size * Math.min(1, e * 1.3);
        drawSprite(g, it.sprite, it.x + (it.size - sz) / 2, it.y + (it.size - sz) / 2, sz);
      }
    }
    // действия
    for (const ac of actors.values()) {
      const base = ac.kind === 'chew' ? ac.a : ac.b || ac.a;
      const sprite = base.sprite;
      if (ac.kind === 'chew') {
        // грызёт: тянется к цели и обратно, летят щепки или листья
        const T = ac.target || { x: base.x, y: base.y, w: C, h: C };
        const cx = T.x + T.w / 2;
        const cy = T.y + T.h / 2;
        const dx = cx - (base.x + base.size / 2);
        const dy = cy - (base.y + base.size / 2);
        const len = Math.hypot(dx, dy) || 1;
        // издалека (из полосы под деревом) — сначала подходит к цели, грызёт, потом возвращается
        const far = len > C * 0.9;
        const reach = far ? len - C * 0.55 : 0;
        const go = far ? ease(clamp(te / 0.25)) * (1 - ease(clamp((te - 0.8) / 0.2))) : 0;
        const k = Math.max(0, Math.sin(te * Math.PI * 7)) * Math.min(len * 0.5, C * 0.25) + reach * go;
        // догрыз и перешёл на новое место (например, от съеденного куста к стволу)
        const to = ac.b && (ac.b.x !== base.x || ac.b.y !== base.y) ? ac.b : null;
        const m = to ? ease(clamp((te - 0.75) / 0.25)) : 0;
        const bx = to ? lerp(base.x, to.x, m) : base.x;
        const by = to ? lerp(base.y, to.y, m) - Math.sin(m * Math.PI) * C * 0.2 : base.y;
        const bs = to ? lerp(base.size, to.size, m) : base.size;
        drawFacing(g, sprite, bx + (dx / len) * k * (1 - m), by + (dy / len) * k * (1 - m), bs, 1, m > 0 ? to.x < base.x : Math.abs(dx) > C * 0.15 ? dx < 0 : !!base.flip);
        chips(g, cx, cy, te, C, CHEW[ac.e.type]);
      } else if (ac.kind === 'lunge') {
        // бросается на жертву (или к месту жертвы) и возвращается (или остаётся там)
        const v = ac.victim;
        const tx = v ? v.x + v.size / 2 - base.size / 2 : (ac.target ? ac.target.x + (ac.target.w - base.size) / 2 : ac.a.x);
        const ty = v ? v.y + v.size / 2 - base.size / 2 : (ac.target ? ac.target.y + (ac.target.h - base.size) / 2 : ac.a.y);
        let x;
        let y;
        const end = ac.b || ac.a;
        if (te < 0.45) {
          const k = ease(te / 0.45);
          x = lerp(ac.a.x, tx, k);
          y = lerp(ac.a.y, ty, k) - Math.sin(k * Math.PI) * C * 0.25;
        } else {
          const k = ease((te - 0.45) / 0.55);
          x = lerp(tx, end.x, k);
          y = lerp(ty, end.y, k);
        }
        const sz = lerp(ac.a.size, end.size, clamp(te));
        const ld = te < 0.45 ? tx - ac.a.x : end.x - tx;
        if (ac.a.type === 'woodpecker' && te > 0.4 && te < 0.7) {
          // дятел достаёт короеда: несколько ударов клювом (18.12.2026)
          x += Math.pow(Math.max(0, Math.sin(((te - 0.4) / 0.3) * Math.PI * 4)), 3) * C * 0.12;
        }
        drawMover(g, base, now, Math.abs(ld) > 1 ? ld : 1, x, y, sz, ac.b ? 1 : Math.max(0, 1 - clamp((te - 0.6) / 0.4)));
        if (te > 0.35 && te < 0.7) chips(g, tx + sz / 2, ty + sz / 2, (te - 0.35) / 0.35, C * 0.7, ac.e.type === 'birdEats' ? 'leaf' : 'wood');
      } else if (ac.kind === 'buzz') {
        // пчела кружит над цветком, сыплется пыльца
        const T = ac.target || { x: base.x, y: base.y, w: C, h: C };
        const ang = te * Math.PI * 4;
        const r = C * 0.28;
        const fade = ac.b ? 1 : Math.max(0, 1 - clamp((te - 0.8) / 0.2));
        drawMover(g, base, now, -Math.sin(ang), base.x + Math.cos(ang) * r, base.y - C * 0.15 + Math.sin(ang) * r * 0.5, base.size, fade);
        if (te < 0.9) chips(g, T.x + T.w / 2, T.y + T.h * 0.4, (te * 2) % 1, C * 0.5, 'honey', 2);
      } else if (ac.kind === 'weave') {
        // птица вьёт гнездо: подпрыгивает и укладывает веточки
        const T = ac.target || { x: base.x, y: base.y, w: C, h: C };
        const hop = te < 0.85 ? Math.abs(Math.sin(te * Math.PI * 5)) * C * 0.14 : 0;
        drawMover(g, base, now, 1, base.x, base.y - hop, base.size);
        if (te < 0.85) chips(g, T.x + T.w / 2, T.y + T.h * 0.75, (te * 2.5) % 1, C * 0.45, 'wood', 4);
      } else if (ac.kind === 'peck') {
        // дятел долбит ствол: 5 ударов клювом, щепки летят от места удара; дупло появляется в конце
        const T = ac.target || { x: base.x, y: base.y, w: C, h: C };
        const cx = T.x + T.w / 2;
        const bc = base.x + base.size / 2;
        const dir = Math.abs(cx - bc) > 1 ? Math.sign(cx - bc) : 1;
        // если дятел в этот же ход улетает — долбит до 0.6, дальше его уводит блок «ушедшие»
        const tp = ac.b ? te : te / 0.6;
        if (tp <= 1) {
          const hit = tp < 0.9 ? Math.pow(Math.max(0, Math.sin((tp * Math.PI * 10) / 0.9)), 3) : 0;
          drawFacing(g, sprite, base.x + dir * hit * C * 0.16, base.y + hit * C * 0.04, base.size, 1, dir < 0);
          if (tp < 0.95) chips(g, Math.abs(cx - bc) > 1 ? cx - dir * C * 0.25 : cx, base.y + base.size * 0.45, tp * 1.6, C * 0.6, 'wood', 3);
        }
      } else if (ac.kind === 'nut') {
        // белка сбегает на ветку за орехом и несёт его в дупло
        const t0 = ac.a;
        const tr = ac.e.pos ? posRect(ac.e.pos, C) : { x: t0.x, y: t0.y };
        const ti = step.cur.trunk.find((x) => x.id === ac.e.cell);
        const side = ti && ti.L.length ? -1 : ti && ti.R.length ? 1 : 0;
        const fx = side ? tr.x + side * C + (C - t0.size) / 2 : t0.x;
        const fy = side ? t0.y : tr.y - C + (C - t0.size) / 2;
        let x;
        let y;
        if (te < 0.4) {
          const k = ease(te / 0.4);
          x = lerp(t0.x, fx, k);
          y = lerp(t0.y, fy, k) - Math.sin(k * Math.PI) * C * 0.3;
        } else if (te < 0.55) {
          x = fx;
          y = fy - Math.abs(Math.sin(te * 40)) * C * 0.05;
        } else {
          const k = ease((te - 0.55) / 0.45);
          x = lerp(fx, t0.x, k);
          y = lerp(fy, t0.y, k) - Math.sin(k * Math.PI) * C * 0.3;
        }
        drawFacing(g, sprite, x, y, t0.size, 1, te < 0.4 ? fx < t0.x - 1 : fx > t0.x + 1);
        if (te >= 0.45 && te < 0.95) drawSprite(g, 'nut', x + t0.size * 0.55, y + t0.size * 0.45, t0.size * 0.6);
      }
    }
    if (boss) boss.draw(g, t, now);
    drawPond(g, C, lerp(lv0, lv1, e), now);
    // удары: рамка, тряска, значок
    // если пришёл гость — удар виден, когда он долетел или дошёл
    const th = visitors.length ? clamp((te - 0.35) / 0.4) : te;
    for (const { e: ev, r } of hits) {
      const pulse = Math.sin(Math.min(1, th * 1.6) * Math.PI);
      if (pulse <= 0) continue;
      g.strokeStyle = `rgba(214,48,30,${0.9 * pulse})`;
      g.lineWidth = Math.max(2, C / 14);
      const j = Math.sin(th * 40) * C * 0.05 * pulse;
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
    if (drops.length) drawDrops(g, drops, (boss && boss.meal) || hiveBush ? clamp((t - 0.6) / 0.4) : t, C, now);
    if (wolfEv) drawWolf(g, te, W, C);
    if (storm) drawStorm(g, te, W, C);
    for (const v of visitors) drawVisitor(g, te, v, W, C, now);
    if (d.weather) drawWeather(g, d.weather, t, W, C, step.events, d);
    // 22.12.2026: тьма — тёмная надпись «−N свет» всплывает там, откуда пришла (или над стволом)
    darks.forEach((ev, i) => {
      const r = (ev.pos && posRect(ev.pos, C)) || { x: 3 * C, y: 4 * C, w: C, h: C };
      const k = clamp(t * 1.15 - i * 0.12);
      if (k <= 0 || k >= 1) return;
      g.globalAlpha = Math.min(1, (1 - k) * 2.2);
      g.font = `bold ${Math.max(12, Math.floor(C * 0.4))}px monospace`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineWidth = 3;
      g.strokeStyle = '#d9cdf2';
      g.fillStyle = '#2a1840';
      const txt = `−${ev.lost} ${lightWord}`;
      const tx = Math.min(W - C, Math.max(C, r.x + r.w / 2));
      const ty = r.y + r.h * 0.3 - k * C * 0.9;
      g.strokeText(txt, tx, ty);
      g.fillText(txt, tx, ty);
      g.globalAlpha = 1;
      g.textAlign = 'start';
    });
  };
  // время шага: погода медленнее и с задержкой, чтобы успеть прочитать (решение 07.12.2026)
  const ms = isWeather ? 2500 : boss ? boss.ms : hiveBush ? 2600 : drops.length ? 1500 : wolfEv || storm || visitors.length ? 2200 : d.changes || actors.size || eagle ? 900 : hits.length ? 900 : 1200;
  const hold = isWeather ? 1500 : 250;
  // 13-й круг: смена хода, рост и раздача на 25% быстрее
  const k = TURN_PH.has(step.cur.ph) ? 0.75 : 1;
  return { caption, ms: ms * k, hold: hold * k, draw };
}
// Капли силы в этом шаге: 'gain' — встреча дала каплю (падает к корням), 'grow' — капля поднимается по стволу
// к новой клетке, 'drive' — капля летит в вредителя.
function dropMoves(step, d, C, boss) {
  const out = [];
  const n = Math.max(0, dropsComing(step.cur).drops - dropsComing(step.prev).drops);
  const root = { x: (TRUNK_COL + 0.5) * C, y: (GROUND + 0.8) * C };
  if (n && step.events.some((e) => MEETINGS.has(e.type))) {
    const ev = step.events.filter((e) => MEETINGS.has(e.type)).pop();
    const by = ev.by && (d.cp.get(ev.by) || d.pp.get(ev.by));
    const who = ev.what && [...d.pp.values()].find((x) => x.boss);
    const p = (boss && boss.meal) || (ev.pos && posRect(ev.pos, C)) || (by && { x: by.x, y: by.y, w: by.size, h: by.size }) || (who && { x: who.x, y: who.y, w: who.size, h: who.size });
    if (p) for (let k = 0; k < Math.min(n, 4); k++) out.push({ kind: 'gain', k, n, from: { x: p.x + p.w / 2, y: p.y + p.h / 2 }, to: root });
  }
  const gr = step.events.find((e) => e.type === 'grow' && e.force);
  if (gr && d.grownTrunk.length) {
    const top = { x: root.x, y: (GROUND - 1 - Math.max(...d.grownTrunk) + 0.6) * C };
    for (let k = 0; k < gr.force; k++) out.push({ kind: 'grow', k, n: gr.force, from: root, to: top });
  }
  const dr = step.events.find((e) => e.type === 'driven');
  if (dr) {
    const v = d.removed.find((x) => (x.it.boss && LIVING_T.has(x.it.type)) || (x.ev && x.ev.cause === 'driven'));
    if (v) for (let k = 0; k < (dr.n || 1); k++) out.push({ kind: 'drive', k, n: dr.n || 1, from: root, to: { x: v.it.x + v.it.size / 2, y: v.it.y + v.it.size / 2 } });
  }
  return out;
}
const TURN_PH = new Set(['end', 'grow', 'deal']);
const REPAINT_MS = 90;

// Волк: бежит по земле к стволу, садится и воет (дуги звука), убегает в другую сторону.
function drawWolf(g, t, W, C) {
  const gy = GROUND * C;
  const stop = C * 0.9; // между муравейником и ежом, чтобы не закрывать их
  let x;
  let y = gy;
  let howl = 0;
  if (t < 0.3) {
    const k = ease(t / 0.3);
    x = lerp(-C, stop, k);
    y = gy - Math.abs(Math.sin(k * Math.PI * 6)) * C * 0.1;
  } else if (t < 0.7) {
    x = stop;
    howl = (t - 0.3) / 0.4;
  } else {
    const k = ease((t - 0.7) / 0.3);
    x = lerp(stop, -C * 1.5, k);
    y = gy - Math.abs(Math.sin(k * Math.PI * 6)) * C * 0.1;
  }
  g.save();
  if (t >= 0.7) {
    // убегает назад — разворачивается
    g.translate(x + C, 0);
    g.scale(-1, 1);
    drawSprite(g, 'wolf', 0, y, C);
  } else drawSprite(g, 'wolf', x, y, C);
  g.restore();
  if (howl > 0) {
    g.save();
    g.strokeStyle = '#ffffff';
    g.lineWidth = Math.max(1, C / 16);
    const hx = x + C * 0.8;
    const hy = y + C * 0.15;
    for (let k = 0; k < 3; k++) {
      const ph = (howl * 2 + k / 3) % 1;
      g.globalAlpha = Math.max(0, 1 - ph) * Math.sin(howl * Math.PI);
      g.beginPath();
      g.arc(hx, hy, C * (0.3 + ph * 2.2), -Math.PI * 0.45, -Math.PI * 0.05);
      g.stroke();
    }
    g.restore();
  }
}

// Гость: прилетает (сверху) или приходит (по земле от края) к цели.
// mode 'eat' — клюёт или ест и уходит (летун — в другую сторону, зверь — откуда пришёл);
// 'back' — останавливается не дойдя, мнётся и поворачивает назад; 'fizzle' — проступает у ствола и тает.
function drawVisitor(g, t, v, W, C, now) {
  const { type, r, mode, from } = v;
  // гость со скамейки (полёвка) вырастает из маленькой иконки до обычного роста по пути к цели
  const sz = from ? Math.max(from.size, C * 0.85) : C;
  if (mode === 'fizzle') {
    const a = Math.sin(clamp(t) * Math.PI);
    drawSprite(g, type, r.x + (C - sz) / 2, r.y + (C - sz) / 2 + (1 - a) * C * 0.15, sz, a * 0.9);
    return;
  }
  const fly = FLYERS.has(type);
  const gy = GROUND * C + C - sz;
  const cx = r.x + r.w / 2;
  const left = from ? from.x + from.size / 2 <= cx : cx < W / 2;
  const s0 = left ? -1 : 1; // с какой стороны пришёл
  let px;
  let py;
  if (mode === 'back') {
    px = cx - sz / 2 + s0 * C * 1.8;
    py = fly ? r.y - C * 0.6 : gy;
  } else if (fly) {
    px = r.x + s0 * C * 0.35;
    py = r.y - C * 0.45;
  } else {
    px = cx - sz / 2 + s0 * C * 0.45;
    py = gy;
  }
  const sx = from ? from.x - (sz - from.size) / 2 : left ? -sz : W;
  const sy = from ? from.y - (sz - from.size) : fly ? -sz : gy;
  // летун, который поел, улетает в другую сторону; остальные — туда, откуда пришли
  const out = fly && mode === 'eat' ? -s0 : s0;
  const ex = out < 0 ? -sz * 2 : W + sz;
  const ey = fly ? -sz * 1.5 : gy;
  const step = (k) => (fly ? -Math.abs(Math.sin(k * Math.PI * 6)) * C * 0.08 : type === 'snake' ? Math.sin(k * Math.PI * 6) * C * 0.06 : -Math.abs(Math.sin(k * Math.PI * 6)) * C * 0.08);
  let x;
  let y;
  let face = -s0; // смотрит на цель
  if (t < 0.35) {
    const k = ease(t / 0.35);
    x = lerp(sx, px, k);
    y = (fly && !from ? lerp(sy, py, Math.sqrt(k)) : lerp(sy, py, k)) + step(k) * (1 - k);
    if (from && Math.abs(px - sx) > 1) face = px > sx ? 1 : -1;
  } else if (t < 0.6) {
    const k = (t - 0.35) / 0.25;
    x = px;
    y = py;
    if (mode === 'eat') {
      // клюёт или ест: два наклона к цели
      x += face * Math.abs(Math.sin(k * Math.PI * 2)) * C * 0.18;
      y += Math.abs(Math.sin(k * Math.PI * 2)) * C * (fly ? 0.22 : 0.06);
    } else if (k > 0.5) face = out; // постоял и развернулся
  } else {
    const k = ease((t - 0.6) / 0.4);
    face = out;
    x = lerp(px, ex, k);
    y = lerp(py, ey, k) + step(k);
  }
  const ds = from && t < 0.35 ? lerp(from.size, sz, ease(t / 0.35)) : sz;
  const dx = x + (sz - ds) / 2;
  const dy = y + (sz - ds);
  drawMover(g, { type }, now, face, dx, dy, ds);
  if (mode === 'back' && t > 0.38 && t < 0.62) {
    // знак «нельзя» над головой
    const a = Math.sin(((t - 0.38) / 0.24) * Math.PI);
    const rr = C * 0.16;
    const hx = x + sz / 2;
    const hy = y - rr * 1.4;
    g.save();
    g.globalAlpha = a;
    g.fillStyle = '#fff6e6';
    g.beginPath();
    g.arc(hx, hy, rr, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#d6301e';
    g.lineWidth = Math.max(2, C / 18);
    g.stroke();
    g.beginPath();
    g.moveTo(hx - rr * 0.7, hy + rr * 0.7);
    g.lineTo(hx + rr * 0.7, hy - rr * 0.7);
    g.stroke();
    g.restore();
  }
}

// Ураган: вихрь идёт по полю слева направо, качаясь.
function drawStorm(g, t, W, C) {
  const sz = C * 2.4;
  const x = lerp(-sz, W, ease(t)) + Math.sin(t * Math.PI * 6) * C * 0.2;
  const y = GROUND * C + C - sz;
  drawSprite(g, 'hurricane', x, y, sz, Math.min(1, Math.sin(t * Math.PI) * 2));
  g.save();
  g.globalAlpha = Math.sin(t * Math.PI) * 0.6;
  g.strokeStyle = '#ffffff';
  g.lineWidth = Math.max(1, C / 20);
  for (let k = 0; k < 10; k++) {
    const yy = (((k * 37) % 100) / 100) * GROUND * C;
    const xx = (((k * 61) % 100) / 100) * W + t * W * 1.5 - W * 0.6;
    g.beginPath();
    g.moveTo(xx, yy);
    g.lineTo(xx + C * 1.2, yy);
    g.stroke();
  }
  g.restore();
}

function drawWeather(g, ev, t, W, C, events, d) {
  const H = GROUND * C;
  const a = Math.sin(Math.min(1, t) * Math.PI);
  const big = C * 2;
  // 22.12.2026 (п. 13 владельца): знак погоды — в небе слева вверху, а не на стволе посреди дерева
  const sx = C * 1.25;
  const sy = C * 1.7;
  drawSprite(g, ev.what, sx - big / 2, sy - big / 2, big, Math.min(1, a * 1.4));
  g.save();
  g.globalAlpha = a * 0.8;
  if (ev.what === 'rain') {
    g.strokeStyle = ev.season === 'winter' ? '#ffffff' : '#2f6fb0';
    g.lineWidth = Math.max(1, C / 24);
    for (let k = 0; k < 50; k++) {
      const x = (((k * 97) % 100) / 100) * W;
      const y = ((((k * 53) % 100) / 100) * H + t * H * 2.2) % H;
      g.beginPath();
      g.moveTo(x, y);
      if (ev.season === 'winter') g.lineTo(x + 1, y + 1);
      else g.lineTo(x - C * 0.08, y + C * 0.3);
      g.stroke();
    }
  } else if (ev.what === 'wind') {
    g.strokeStyle = '#ffffff';
    g.lineWidth = Math.max(1, C / 20);
    for (let k = 0; k < 14; k++) {
      const y = (((k * 37) % 100) / 100) * H + Math.sin(t * 6 + k) * C * 0.15;
      const x = (((k * 61) % 100) / 100) * W + t * W * 2 - W * 0.8;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + C * 1.4, y);
      g.stroke();
    }
  } else if (ev.what === 'lightning') {
    if (t > 0.3 && t < 0.42) {
      g.globalAlpha = 0.7;
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, W, H);
    }
    // молния бьёт в ветку
    const hit = events.find((e) => e.type === 'lightningBranch' || e.type === 'lightningTop');
    if (hit && t > 0.28 && t < 0.6) {
      const r = hitRect(hit, d, C);
      if (r) bolt(g, sx, r.x + r.w / 2, r.y + r.h / 2, C, 1);
    } else if (t > 0.28 && t < 0.5) bolt(g, sx, W * 0.55, H * 0.7, C, 0.9);
  } else if (ev.what === 'sun') {
    g.fillStyle = 'rgba(255,220,90,0.25)';
    g.beginPath();
    g.arc(sx, sy, C * (1.2 + t * 1.5), 0, Math.PI * 2);
    g.fill();
  } else if (ev.what === 'wildfire') {
    for (let k = 0; k < 7; k++) drawFire(g, k * C, H - C * 0.6 - Math.abs(Math.sin(t * 9 + k)) * C * 0.2, C * 0.8, t * 2500 + k * 150, a);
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
    const el = (now - start) * speed;
    const t = Math.min(1, el / cur.ms);
    if (cur.draw) cur.draw(t, now);
    if (el >= cur.ms + (cur.hold || 0)) cur = null;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  return () => {
    if (cancelled) return;
    cancelled = true;
    done();
  };
}
