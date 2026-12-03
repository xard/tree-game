// Интерфейс: связывает движок, отрисовку и DOM.
// Партия хранится как seed + список действий и при перезагрузке переигрывается (движок детерминирован).

import { createGame, applyAction, legalTargets, canEnd, noTargetReason } from '../engine/engine.js';
import { HAND_MAX, seasonOf } from '../engine/cards.js';
import * as B from '../engine/board.js';
import { STRINGS, detectLang, fmt, countPhrase } from '../i18n.js';
import { renderLogInto } from './log.js';
import {
  COLS, ROWS, drawBoard, drawTrack, drawSprite, targetRect, cellRect, cellAt, CARD_ICON, boardH, trackGeom, waitingGroups,
} from './render.js';

const $ = (id) => document.getElementById(id);
const SAVE_KEY = 'tree-save-v1';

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

function act(action) {
  const before = game.log.length;
  try {
    game = applyAction(game, action);
  } catch (e) {
    message = e.message;
    renderAll();
    return;
  }
  actions.push(action);
  save();
  selected = null;
  info = null;
  message = '';
  flashEvents(game.log.slice(before));
  renderAll();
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

function layout() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const wide = vw >= 860 && vw > vh;
  document.body.classList.toggle('wide', wide);
  let cell;
  if (wide) {
    cell = Math.floor((vh - 130) / (ROWS + 0.5));
  } else {
    // B4: 7 колонок по ширине; если экран низкий — уменьшаем, чтобы влезла рука.
    cell = Math.min(Math.floor((vw - 8) / COLS), Math.floor((vh - 290) / (ROWS + 0.5)));
  }
  const scale = Math.max(1, Math.floor(cell / 16));
  C = scale * 16;
  const W = COLS * C;
  const dpr = window.devicePixelRatio || 1;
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
  document.documentElement.style.setProperty('--board-w', `${W}px`);
}

// ---------------------------------------------------------------- отрисовка

function currentTargets() {
  if (!selected || game.phase !== 'player') return [];
  const type = game.cards[selected].type;
  return legalTargets(game, selected).map((t) => ({ t, r: targetRect(game, type, t, C) }));
}

function drawAll() {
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
  for (const [id, label, glyph] of [['btn-new', S.newGame, '↻'], ['btn-rules', S.rules, '?'], ['btn-full', S.fullscreen, '⛶']]) {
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
  $('effects').textContent = fx.join(' · ');
  const d = game.decks;
  $('decks').textContent = `${S.decks}: ${S.deckNames.buff} ${d.buff.length} · ${S.deckNames.debuff} ${d.debuff.length} · ${S.deckNames.leaf} ${d.leaf.length} · ${S.deckNames.branch} ${d.branch.length}`;

  let text = message;
  if (game.phase === 'over') text = game.result === 'win' ? S.win : game.reason === 'noTrunk' ? S.loseNoTrunk : S.lose;
  else if (game.phase === 'choice') text = S.choosePrune;
  else if (info) text = info.text;
  else if (selected) {
    const type = game.cards[selected].type;
    const has = legalTargets(game, selected).length;
    const why = has ? null : S.noWhy[noTargetReason(game, selected)];
    text = `${S.names[type]}: ${S.desc[type] || ''} ${has ? '' : `— ${S.noTarget}${why ? `: ${why}` : ''}`}`;
  } else if (game.hand.length > HAND_MAX) text = S.handOver;
  const st = $('status');
  st.textContent = text;
  st.className = game.phase === 'over' ? (game.result === 'win' ? 'win' : 'lose') : '';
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
    if (id === selected) btn.classList.add('sel');
    const playable = playerPhase && legalTargets(game, id).length > 0;
    if (!playable) btn.classList.add('dim');
    btn.appendChild(iconCanvas(type, 32));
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

function describeCell(cellId) {
  if (cellId === 'strip') return describeStrip();
  const parts = [];
  const N = S.names;
  if (cellId === 'root' || cellId === 'bush') {
    for (const e of B.ents(game)) if (e.at === 'root' || e.at === 'bush') parts.push(N[e.type] || e.type);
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
  return `${S.cellInfo}: ${parts.length ? parts.join(', ') : S.empty}`;
}

// ---------------------------------------------------------------- ввод

function onBoardTap(ev) {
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
      act({ type: 'play', card: selected, target: hit.t });
      return;
    }
  }
  const cell = cellAt(game, px, py, C);
  selected = null;
  info = cell ? { cell, text: describeCell(cell) } : null;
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
  const text = w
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
  $('btn-rules').onclick = () => {
    $('rules-body').innerHTML = S.help;
    $('rules').hidden = false;
  };
  $('rules').onclick = (e) => {
    if (e.target.id === 'rules' || e.target.id === 'rules-close') $('rules').hidden = true;
  };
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
