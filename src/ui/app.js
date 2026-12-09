// Интерфейс: связывает движок, отрисовку и DOM.
// Партия хранится как seed + список действий и при перезагрузке переигрывается (движок детерминирован).

import { createGame, applyAction, legalTargets, canEnd, noTargetReason, setTracer } from '../engine/engine.js';
import { buildSteps, playSteps } from './anim.js';
import { HAND_MAX, seasonOf } from '../engine/cards.js';
import * as B from '../engine/board.js';
import { STRINGS, detectLang, fmt, countPhrase } from '../i18n.js';
import { renderLogInto, richText } from './log.js';
import {
  COLS, ROWS, drawBoard, drawTrack, drawSprite, targetRect, cellRect, cellAt, CARD_ICON, boardH, trackGeom, waitingGroups, bushBeavers,
} from './render.js';

const $ = (id) => document.getElementById(id);
const SAVE_KEY = 'tree-save-v4'; // v4 — восьмой круг (09.12.2026): старые записи ходов с новыми правилами не совпадут

let lang = detectLang();
let S = STRINGS[lang];
let game;
let seed;
let actions = [];
let selected = null;
let info = null; // { cell, text }
let flash = [];
let flashTimer = null;
let message = '';
let C = 48;
// анимация хода: 1 — обычная, 2 — быстрая, 0 — выключена
let animSpeed = Number(localStorage.getItem('tree-anim') ?? 1);
let cancelAnim = null;

// ---------------------------------------------------------------- партия

function newSeed() {
  return Math.random().toString(36).slice(2, 8);
}

function startGame(sd) {
  seed = sd;
  actions = [];
  game = createGame(seed);
  selected = null;
  info = null;
  message = '';
  save();
  renderAll(true);
}

function load() {
  const url = new URL(location.href);
  const fromUrl = url.searchParams.get('seed');
  if (fromUrl) return startGame(fromUrl);
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (saved && saved.seed) {
      let s = createGame(saved.seed);
      for (const a of saved.actions) s = applyAction(s, a);
      seed = saved.seed;
      actions = saved.actions;
      game = s;
      renderAll(true);
      return undefined;
    }
  } catch (e) {
    console.warn('save broken, new game', e);
  }
  return startGame(newSeed());
}

function save() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ seed, actions }));
  } catch {
    /* приватный режим — без сохранения */
  }
}

const snap = (st) => {
  const { log: _l, ...rest } = st;
  return { s: structuredClone(rest), n: st.log.length };
};

function act(action, fly = null) {
  if (cancelAnim) cancelAnim();
  const before = game.log.length;
  const frames = animSpeed ? [snap(game)] : null;
  if (frames) setTracer((st) => frames.push(snap(st)));
  try {
    game = applyAction(game, action);
  } catch (e) {
    message = e.message;
    renderAll();
    return;
  } finally {
    setTracer(null);
  }
  actions.push(action);
  save();
  selected = null;
  info = null;
  message = '';
  if (frames && fly) flyCard(fly, () => animate(frames, before), () => {
    flashEvents(game.log.slice(before));
    renderAll();
  });
  else if (frames) animate(frames, before);
  else {
    flashEvents(game.log.slice(before));
    renderAll();
  }
}

// Карта летит из руки на своё место на поле (решение владельца 07.12.2026), потом — анимация хода.
function flyCard({ type, from, to }, then, skip) {
  if (!from || !to) {
    then();
    return;
  }
  const size = Math.round(Math.max(28, Math.min(56, to.w)));
  const el = iconCanvas(type, size);
  el.className = 'fly';
  const x0 = from.left + from.width / 2 - size / 2;
  const y0 = from.top + from.height / 2 - size / 2;
  el.style.left = `${x0}px`;
  el.style.top = `${y0}px`;
  document.body.appendChild(el);
  document.body.classList.add('busy');
  const dx = to.x + to.w / 2 - size / 2 - x0;
  const dy = to.y + to.h / 2 - size / 2 - y0;
  const anim = el.animate([
    { transform: 'translate(0,0) scale(1)' },
    { transform: `translate(${dx / 2}px,${dy / 2 - 40}px) scale(1.25)`, offset: 0.5 },
    { transform: `translate(${dx}px,${dy}px) scale(1)` },
  ], { duration: 480 / animSpeed, easing: 'ease-in-out', fill: 'forwards' });
  let over = false;
  const finish = (skipped) => {
    if (over) return;
    over = true;
    el.remove();
    cancelAnim = null;
    if (skipped) {
      document.body.classList.remove('busy');
      skip();
    } else then();
  };
  cancelAnim = () => finish(true);
  anim.onfinish = () => finish(false);
  // страховка: если браузер не сообщил о конце полёта (вкладка в фоне и т. п.), ход не зависает
  setTimeout(() => finish(false), 480 / animSpeed + 200);
  renderHand(); // карта уже в полёте — из руки её убираем
}

// Проигрывает ход на поле, потом показывает итог. Нажатие на поле — сразу к итогу.
function animate(frames, before) {
  const steps = buildSteps(frames, game.log);
  const dpr = window.devicePixelRatio || 1;
  const g = $('board').getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  document.body.classList.add('busy');
  renderLog();
  cancelAnim = playSteps(steps, {
    g, C, dpr, lang, speed: animSpeed,
    uiFor: (st) => ({ seasonName: cap(S.seasons[seasonOf(Math.min(st.turn, 32))]), waitLabel: S.waitShort }),
    onCaption: (text) => {
      $('overlay').textContent = text;
      $('overlay').className = '';
      $('status').textContent = text;
    },
    done: () => {
      cancelAnim = null;
      document.body.classList.remove('busy');
      flashEvents(game.log.slice(before));
      renderAll();
    },
  });
}

function flashEvents(evs) {
  const cells = new Set();
  for (const e of evs) if (e.cell && e.type !== 'play' && e.type !== 'grow') cells.add(e.cell);
  flash = [...cells].map((c) => cellRect(game, c, C)).filter(Boolean);
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => {
    flash = [];
    drawAll();
  }, 1600);
}

// ---------------------------------------------------------------- размеры

// Решение 07.12.2026: на телефоне поле занимает всю ширину, поэтому клетка не обязана быть
// кратной 16 пикселям (пиксели спрайтов могут отличаться на 1 физический пиксель — на глаз незаметно).
// На широком экране — кратно 16 физическим пикселям, там места хватает.
function snapCell(cell, dpr, exact) {
  if (!exact) return Math.floor(cell * dpr) / dpr;
  return (Math.max(1, Math.floor((cell * dpr) / 16)) * 16) / dpr;
}

const ACT_W = 84;
const CARD_H = 54;

function layout() {
  const vh = window.innerHeight;
  const dpr = window.devicePixelRatio || 1;
  const wide = window.innerWidth >= 860 && window.innerWidth > vh;
  document.body.classList.toggle('wide', wide);
  document.documentElement.classList.toggle('narrow', !wide); // без полосы прокрутки: на телефоне её и так нет
  const vw = document.documentElement.clientWidth || window.innerWidth;
  const root = document.documentElement.style;
  let cell;
  if (wide) {
    cell = (vh - 130) / (ROWS + 0.5);
  } else {
    // Телефон: всё окно — игра. Поле во всю ширину, если по высоте хватает места под карты.
    const cardW = Math.floor((vw - 8 - ACT_W - 4 - 3 * 4) / 4);
    root.setProperty('--card-w', `${cardW}px`);
    root.setProperty('--card-h', `${CARD_H}px`);
    root.setProperty('--act-w', `${ACT_W}px`);
    const headerH = document.querySelector('header').offsetHeight;
    const controlsH = 2 * CARD_H + 4;
    const rest = headerH + 9 + 7 + controlsH + trackGeom(vw).h + 2;
    cell = Math.min(vw / COLS, (vh - rest) / (ROWS + 0.5));
  }
  applySize(snapCell(Math.max(16, cell), dpr, wide), wide, vw, dpr);
  if (!wide) {
    // доводка по факту: низ кнопок должен совпасть с низом экрана
    const over = $('controls').getBoundingClientRect().bottom + window.scrollY - vh;
    if (Math.abs(over) > 1) {
      const fit = Math.min(vw / COLS, C - over / (ROWS + 0.5));
      applySize(snapCell(Math.max(16, fit), dpr, false), wide, vw, dpr);
    }
  }
}

function applySize(c, wide, vw, dpr) {
  C = c;
  const root = document.documentElement.style;
  root.setProperty('--cell', `${C}px`);
  const W = COLS * C;
  const board = $('board');
  board.style.width = `${W}px`;
  board.style.height = `${boardH(C)}px`;
  board.width = Math.round(W * dpr);
  board.height = Math.round(boardH(C) * dpr);
  const track = $('track');
  const th = trackGeom(W).h;
  track.style.width = `${W}px`;
  track.style.height = `${th}px`;
  track.width = Math.round(W * dpr);
  track.height = Math.round(th * dpr);
  $('overlay').style.left = `${Math.round(C * 2)}px`;
  root.setProperty('--board-w', `${wide ? W : vw}px`);
}

// ---------------------------------------------------------------- отрисовка

function currentTargets() {
  if (!selected || game.phase !== 'player') return [];
  const type = game.cards[selected].type;
  return legalTargets(game, selected).map((t) => ({ t, r: targetRect(game, type, t, C) }));
}

function drawAll() {
  if (cancelAnim) return; // идёт анимация — поле рисует она
  const dpr = window.devicePixelRatio || 1;
  const bg = $('board').getContext('2d');
  bg.setTransform(dpr, 0, 0, dpr, 0, 0);
  const ui = {
    targets: currentTargets().map((x) => x.r),
    options: game.phase === 'choice' ? game.pending.options.map((id) => cellRect(game, id, C)) : [],
    flash,
    info: info && info.cell ? cellRect(game, info.cell, C) : null,
    lost: recentLosses(),
    seasonName: cap(S.seasons[seasonOf(Math.min(game.turn, 32))]),
    waitLabel: S.waitShort,
    time: performance.now(), // огонь и дым двигаются
  };
  drawBoard(bg, game, C, ui);
  const tg = $('track').getContext('2d');
  tg.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawTrack(tg, game, COLS * C, info && info.track != null ? info.track : null);
}

// Что дерево потеряло с конца вашего прошлого хода — показывается метками, пока вы ходите.
const LOSS_ICON = { fire: 'fire', lightning: 'lightning' };
function recentLosses() {
  if (game.phase === 'over') return [];
  const out = [];
  for (let n = game.log.length - 1; n >= 0; n--) {
    const e = game.log[n];
    if (e.turn < game.turn - 1) break;
    const fresh = e.turn === game.turn ? e.ph === 'grow' : ['creatures', 'debuff', 'weather', 'end'].includes(e.ph);
    if (!fresh || !e.pos) continue;
    if (e.type === 'branchCellLost' || e.type === 'trunkLost') out.push({ pos: e.pos, icon: LOSS_ICON[e.cause] || null });
  }
  return out;
}

function renderAll(resized = false) {
  if (resized) layout();
  document.documentElement.lang = lang;
  document.title = S.title;
  $('title').textContent = S.title;
  const season = seasonOf(Math.min(game.turn, 32));
  $('turn').textContent = `${S.turn} ${game.turn}/32 · ${S.seasons[season]}`;
  $('btn-lang').textContent = S.lang;
  // На узком экране — значки, полные названия в подсказке.
  const narrow = window.innerWidth < 520;
  const speedLabel = S.animSpeed[animSpeed];
  for (const [id, label, glyph] of [['btn-new', S.newGame, '↻'], ['btn-rules', S.rules, '?'], ['btn-full', S.fullscreen, '⛶'], ['btn-speed', speedLabel, ['⏸', '▶', '⏩'][animSpeed]]]) {
    $(id).textContent = narrow ? glyph : label;
    $(id).title = label;
    $(id).setAttribute('aria-label', label);
  }
  $('log-title').textContent = S.log;
  $('seed').textContent = `${S.seed}: ${seed}`;
  renderStatus();
  renderHand();
  renderLog();
  drawAll();
}

function renderStatus() {
  const fx = [];
  const E = S.effects;
  if (game.fx.wildfire) fx.push(E.wildfire);
  if (game.fx.smoke) fx.push(E.smoke);
  if (game.fx.fireRing) fx.push(E.fireRing);
  if (game.fx.snakeFast) fx.push(E.snakeFast);
  if (game.boost.buff) fx.push(E.birdBoost);
  if (game.boost.debuff) fx.push(E.pestBoost);
  if (game.moveBonus < 0) fx.push(E.frozen);
  if (game.moveBonus > 0) fx.push(E.extra);
  // что держит рост ствола (рост — в начале следующего хода)
  const holders = [...new Set(B.ents(game).filter((e) => ['beaver', 'beetle', 'vole'].includes(e.type)).map((e) => e.type))];
  if (holders.length && game.phase !== 'over') fx.push(fmt(E.noGrow, { what: holders.map((t) => S.counts[t][0]).join(', ') }));
  if (game.phase !== 'over' && game.fc && game.fc.weather) fx.push(fmt(E.forecast, { what: S.names[game.cards[game.fc.weather].type] }));
  $('effects').textContent = fx.join(' · ');
  const d = game.decks;
  $('decks').textContent = `${S.decks}: ${S.deckNames.buff} ${d.buff.length} · ${S.deckNames.debuff} ${d.debuff.length} · ${S.deckNames.leaf} ${d.leaf.length} · ${S.deckNames.branch} ${d.branch.length}`;

  let text = message;
  let short = '';
  if (game.phase === 'over') text = game.result === 'win' ? S.win : game.reason === 'noTrunk' ? S.loseNoTrunk : S.lose;
  else if (game.phase === 'choice') text = S.choosePrune;
  else if (info) {
    text = info.text;
    short = info.short || '';
  }
  else if (selected) {
    const type = game.cards[selected].type;
    const has = legalTargets(game, selected).length;
    const why = has ? null : S.noWhy[noTargetReason(game, selected)];
    const where = has ? fmt(S.canPlace, { n: has }) : `${S.noTarget[0].toLowerCase()}${S.noTarget.slice(1)}${why ? `: ${why}` : ''}`;
    text = `${S.names[type]}: ${S.desc[type] || ''} — ${where}`;
    short = `${S.names[type]} — ${where}`;
  } else if (game.hand.length > HAND_MAX) text = S.handOver;
  const st = $('status');
  st.textContent = '';
  if (text) richText(st, text, lang);
  st.className = game.phase === 'over' ? (game.result === 'win' ? 'win' : 'lose') : '';
  // на телефоне подсказка и эффекты — поверх верхнего ряда неба
  const ov = $('overlay');
  ov.className = st.className;
  const fill = (t) => {
    ov.textContent = '';
    if (t) richText(ov, t, lang);
    if (fx.length) {
      const f = document.createElement('div');
      f.className = 'fx';
      f.textContent = fx.join(' · ');
      ov.appendChild(f);
    }
  };
  fill(text);
  // не влезло в плашку над полем — там короткая строка, полный текст под картами
  const cut = !!text && ov.scrollHeight > ov.clientHeight;
  if (cut) fill(`${short || text.slice(0, 80)} ${S.moreBelow}`);
  st.classList.toggle('full-hidden', !cut);
  $('banner').hidden = game.phase !== 'over';
  $('banner-text').textContent = game.result === 'win' ? S.win : game.reason === 'noTrunk' ? S.loseNoTrunk : S.lose;
  $('banner-new').textContent = S.newGame;
}

function iconCanvas(type, px) {
  const c = document.createElement('canvas');
  const dpr = window.devicePixelRatio || 1;
  c.width = px * dpr;
  c.height = px * dpr;
  c.style.width = `${px}px`;
  c.style.height = `${px}px`;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  drawSprite(g, CARD_ICON[type] || type, 0, 0, px * dpr);
  return c;
}

function renderHand() {
  const hand = $('hand');
  hand.innerHTML = '';
  const playerPhase = game.phase === 'player';
  for (const id of game.hand) {
    const type = game.cards[id].type;
    const btn = document.createElement('button');
    btn.className = 'card';
    btn.dataset.card = id;
    if (id === selected) btn.classList.add('sel');
    const playable = playerPhase && legalTargets(game, id).length > 0;
    if (!playable) btn.classList.add('dim');
    btn.appendChild(iconCanvas(type, document.body.classList.contains('wide') ? 32 : 28));
    const label = document.createElement('span');
    label.textContent = S.names[type];
    btn.appendChild(label);
    btn.disabled = !playerPhase;
    btn.onclick = () => {
      selected = selected === id ? null : id;
      info = null;
      message = '';
      renderStatus();
      renderHand();
      drawAll();
    };
    hand.appendChild(btn);
  }
  const over = game.hand.length > HAND_MAX;
  $('btn-end').textContent = S.endTurn;
  $('btn-end').disabled = !canEnd(game);
  $('btn-discard').textContent = S.discard;
  $('btn-discard').hidden = !selected;
  $('btn-discard').classList.toggle('warn', over);
  $('hand-count').textContent = `${game.hand.length}/${HAND_MAX}`;
  $('hand-count').classList.toggle('warn', over);
}

function renderLog() {
  renderLogInto($('log'), game, lang);
}

// ---------------------------------------------------------------- справка о клетке

const cap = (t) => t[0].toUpperCase() + t.slice(1);

// Полоса под деревом: кто там и что будет делать.
function describeStrip() {
  const parts = waitingGroups(game).map((g, i) => {
    const job = g.hungry ? 'hungry' : g.type;
    const doing = (g.n > 1 ? S.pestDoingMany : S.pestDoing)[job] || S.waitDoes[g.type];
    const name = countPhrase(lang, g.type, g.n);
    return (i ? name[0].toLowerCase() + name.slice(1) : name) + (doing ? ` — ${doing}` : '');
  });
  return `${S.waitLabel}: ${parts.join('; ')}`;
}

function describeCell(cellId, brief = false) {
  if (cellId === 'strip') return brief ? S.waitLabel : describeStrip();
  const parts = [];
  const N = S.names;
  if (cellId === 'root' || cellId === 'bush') {
    for (const e of B.ents(game)) if (e.at === 'root' || e.at === 'bush') parts.push(N[e.type] || e.type);
    for (const e of bushBeavers(game)) parts.push(N[e.type] || e.type);
  } else {
    const t = B.trunkCell(game, cellId);
    const b = B.branchCell(game, cellId);
    if (t) {
      parts.push(N.trunk);
      if (t.bark) parts.push(N.bark);
      if (t.hollow) parts.push(`${N.hollow}${t.hollow.nuts ? ` (${N.nut} ×${t.hollow.nuts})` : ''}`);
    }
    if (b) {
      parts.push(N.branch);
      const leaves = (b.leafTop ? 1 : 0) + (b.leafBottom ? 1 : 0);
      if (leaves) parts.push(`${N.leaf} ×${leaves}`);
    }
    for (const e of B.entsAt(game, cellId)) parts.push(N[e.type] || e.type);
  }
  // что существа на этой клетке сделают, когда вы закончите ход
  const notes = [];
  const here = cellId === 'root' || cellId === 'bush' ? B.ents(game).filter((e) => e.at === 'root' || e.at === 'bush') : B.entsAt(game, cellId);
  for (const e of here) {
    const t = entNote(e);
    if (t) notes.push(`${N[e.type] || e.type} — ${t}`);
  }
  if (brief) return `${S.cellInfo}: ${parts.length ? parts.join(', ') : S.empty}`;
  return `${S.cellInfo}: ${parts.length ? parts.join(', ') : S.empty}${notes.length ? `. ${notes.join('. ')}` : ''}`;
}

function entNote(e) {
  const W = S.entNow;
  if (e.type === 'fungus') return W.fungus;
  if (e.type === 'mistletoe') {
    if (e.dryAt != null) return W.mistletoeDry;
    const b = B.branchCell(game, e.at);
    return b && (b.leafTop || b.leafBottom) ? W.mistletoeLeaf : W.mistletoeBare;
  }
  if (e.type === 'crow') return W.crow;
  if (e.type === 'caterpillarGreen' || e.type === 'caterpillarBlack') return `${S.pestDoing[e.hungry ? 'hungry' : e.type]}; ${W.caterpillar}`;
  if (e.type === 'beaver' || e.type === 'beetle') return S.pestDoing[e.hungry ? 'hungry' : e.type === 'beaver' && B.bush(game) ? 'beaverBush' : e.type];
  if (e.type === 'vole' || e.type === 'snake' || e.type === 'moose' || e.type === 'bear') return S.waitDoes[e.type];
  return '';
}

// ---------------------------------------------------------------- ввод

function onBoardTap(ev) {
  if (cancelAnim) {
    cancelAnim();
    return;
  }
  const rect = $('board').getBoundingClientRect();
  const px = ev.clientX - rect.left;
  const py = ev.clientY - rect.top;
  const inside = (r) => r && px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h;
  if (game.phase === 'choice') {
    const id = game.pending.options.find((o) => inside(cellRect(game, o, C)));
    if (id) act({ type: 'choose', target: id });
    return;
  }
  if (selected) {
    const hit = currentTargets().find((x) => inside(x.r));
    if (hit) {
      const btn = document.querySelector(`#hand [data-card="${selected}"]`);
      const br = $('board').getBoundingClientRect();
      act({ type: 'play', card: selected, target: hit.t }, {
        type: game.cards[selected].type,
        from: btn ? btn.getBoundingClientRect() : null,
        to: { x: br.left + hit.r.x, y: br.top + hit.r.y, w: hit.r.w, h: hit.r.h },
      });
      return;
    }
  }
  const cell = cellAt(game, px, py, C);
  selected = null;
  info = cell ? { cell, text: describeCell(cell), short: describeCell(cell, true) } : null;
  renderStatus();
  renderHand();
  drawAll();
}

// Нажатие на клетку шкалы погоды: что эта погода сделала (или что ход ещё впереди).
function onTrackTap(ev) {
  const rect = $('track').getBoundingClientRect();
  const tg = trackGeom(COLS * C);
  const col = tg.colAt(ev.clientX - rect.left);
  const row = Math.floor((ev.clientY - rect.top) / (tg.cw + 2));
  if (col < 0 || row < 0 || row > 1) return;
  const i = row * 16 + col;
  const n = i + 1;
  const season = seasonOf(n);
  const w = game.track[i];
  const fw = !w && game.phase !== 'over' && n === game.turn && game.fc && game.fc.weather ? game.cards[game.fc.weather].type : null;
  const text = fw
    ? fmt(S.trackForecast, { n, season: S.seasons[season], what: S.names[fw], effect: S.weatherDesc[`${fw}:${season}`] })
    : w
    ? fmt(S.trackPast, { n, season: S.seasons[season], what: S.names[w], effect: S.weatherDesc[`${w}:${season}`] })
    : fmt(S.trackFuture, { n, season: S.seasons[season] });
  selected = null;
  info = info && info.track === i ? null : { track: i, text };
  renderStatus();
  renderHand();
  drawAll();
}

function bind() {
  $('board').addEventListener('click', onBoardTap);
  $('track').addEventListener('click', onTrackTap);
  $('btn-end').onclick = () => act({ type: 'end' });
  $('btn-discard').onclick = () => selected && act({ type: 'discard', card: selected });
  $('btn-new').onclick = () => startGame(newSeed());
  $('banner-new').onclick = () => startGame(newSeed());
  $('btn-lang').onclick = () => {
    lang = lang === 'ru' ? 'en' : 'ru';
    S = STRINGS[lang];
    localStorage.setItem('tree-lang', lang);
    renderAll();
  };
  $('btn-speed').onclick = () => {
    animSpeed = (animSpeed + 1) % 3;
    localStorage.setItem('tree-anim', String(animSpeed));
    renderAll();
  };
  $('btn-rules').onclick = () => {
    $('rules-body').innerHTML = S.help;
    $('rules').hidden = false;
  };
  $('rules').onclick = (e) => {
    if (e.target.id === 'rules' || e.target.id === 'rules-close') $('rules').hidden = true;
  };
  // Телефон: первое касание разворачивает игру на весь экран (кнопка ⛶ возвращает обратно).
  const autoFull = () => {
    const el = document.documentElement;
    if (!document.body.classList.contains('wide') && matchMedia('(pointer: coarse)').matches && !document.fullscreenElement
      && !matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches && el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    }
  };
  document.addEventListener('pointerdown', autoFull, { once: true });
  $('btn-full').onclick = () => {
    const el = document.documentElement;
    if (document.fullscreenElement) document.exitFullscreen();
    else if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
  };
  let t;
  window.addEventListener('resize', () => {
    clearTimeout(t);
    t = setTimeout(() => renderAll(true), 100);
  });
}

bind();
load();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// Живое поле: пока горит пожар, огненное кольцо или дым — огонь мерцает (решение владельца 07.12.2026).
setInterval(() => {
  if (cancelAnim || document.hidden || !game || game.phase === 'over') return;
  if (game.fx.wildfire || game.fx.fireRing || game.fx.smoke) drawAll();
}, 90);
