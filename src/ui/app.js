// Интерфейс: связывает движок, отрисовку и DOM.
// Партия хранится как seed + список действий и при перезагрузке переигрывается (движок детерминирован).

import { createGame, applyAction, legalTargets, canEnd, noTargetReason, setTracer, cardPrice, dropsComing, forcePrice, goalHeight, canDrive, driveList, BOSS_ACTS, DAM_LOGS } from '../engine/engine.js';
import { RULES } from '../engine/rules.js';
import { buildSteps, playSteps } from './anim.js';
import { HAND_MAX, seasonOf, LIVING, weatherShown, NEUTRAL } from '../engine/cards.js';
import * as B from '../engine/board.js';
import { STRINGS, detectLang, fmt, countPhrase, dropsPhrase } from '../i18n.js';
import { renderLogInto, richText, iconImg, placeText, clearIconCache } from './log.js';
import {
  COLS, ROWS, drawBoard, drawTrack, clearSpriteCache, targetRect, cellRect, cellAt, CARD_ICON, boardH, trackGeom, waitingGroups, bushBeavers,
  entPlacements, waitingEnts,
} from './render.js';

const $ = (id) => document.getElementById(id);
const newGame = (sd) => createGame(sd, { cfg: RULES });
const SAVE_KEY = 'tree-save-v21'; // v21 — капли силы, закрытые карты, супер-дебафы, высота 12 (26.12.2026); v20 — лиса, кабан, кукушка крадёт яйцо, 5-5-6-6, пчела на кусте (23.12.2026); v19 — цепочки исправлены, белка ест трутовик, лось ест куст, нейтральные карты (22.12.2026); v18 — яблоки, улей в дупле, листоед, тьма (22.12.2026); v17 — дятел делает дело и улетает (21.12.2026); v16 — гусеницы: омела, кокон, бабочка (18.12.2026); v15 — кукушка не трогает белку // v12 — 15-й круг: свет и цены карт — старые записи ходов не совпадут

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
// 12-й круг (просьба владельца 15.12.2026): все анимации на 75% медленнее — длительности ×1,75
const SLOW = 1.75;
// Система просит меньше движения — фон (снег, дождь, листья) стоит на месте.
const stillMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
let cancelAnim = null;

// ---------------------------------------------------------------- партия

function newSeed() {
  return Math.random().toString(36).slice(2, 8);
}

function startGame(sd) {
  seed = sd;
  actions = [];
  flipped.clear();
  game = newGame(seed);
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
      let s = newGame(saved.seed);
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

// 14-й круг (решение владельца 16.12.2026): где сядут вредители этого хода, если закончить ход сейчас
let pestCache = null;
// 26.12.2026 (владелец): кто придёт — не видно, карты лежат рубашкой вверх. Открывают их сова (все) и приманки
// (тех, кого манят). Ряд заканчивается под клеткой текущего хода; только что открытая карта переворачивается.
const flipped = new Set(); // какие открытые карты уже показаны
const seenCards = () => new Set((game.fc && game.fc.seen) || []);
function renderPests() {
  const pb = $('pests');
  pb.textContent = '';
  if (!game || game.phase === 'over') return;
  const tg = trackGeom(COLS * C);
  const pp = pestPreview();
  if (!pp) return;
  const seen = seenCards();
  const cards = pp.cards;
  const cur = (game.turn - 1) % 16;
  const start = Math.max(0, Math.min(cur - cards.length + 1, 16 - cards.length));
  cards.forEach((c, k) => {
    const open = seen.has(c);
    const ty = game.cards[c].type;
    const no = open && ty !== 'hurricane' && !pp.sat.has(c);
    const chip = document.createElement('span');
    chip.className = 'chip' + (open ? (no ? ' no' : '') + (NEUTRAL.has(ty) ? ' neu' : '') : ' shut');
    if (open && !flipped.has(c)) {
      flipped.add(c);
      if (animSpeed && !stillMotion.matches) chip.classList.add('flip');
    }
    chip.title = open ? S.names[ty] + (no ? ` — ${S.effects.pestNoSit}` : '') : S.effects.shut;
    chip.style.left = `${tg.colX(start + k)}px`;
    chip.style.top = '0px';
    chip.style.width = chip.style.height = `${tg.cw - 1}px`;
    const im = iconImg(open ? ty : 'cardBack', 20);
    if (im) chip.append(im);
    pb.append(chip);
  });
}

function pestPreview() {
  if (!game || game.phase !== 'player' || !game.fc || !game.fc.debuffs || !game.fc.debuffs.length) return null;
  if (pestCache && pestCache.game === game) return pestCache.v;
  const cards = new Set(game.fc.debuffs);
  let after = null;
  setTracer((st) => { if (st.ph === 'debuff') after = structuredClone(st); });
  try {
    let s = game;
    while (s.hand.length > HAND_MAX) s = applyAction(s, { type: 'discard', card: s.hand[0] });
    applyAction(s, { type: 'end' });
  } catch (e) { after = null; } finally { setTracer(null); }
  const v = { cards: game.fc.debuffs.slice(), after, sat: new Set(after ? B.ents(after).filter((e) => cards.has(e.card)).map((e) => e.card) : []) };
  pestCache = { game, v };
  return v;
}

function act(action, fly = null) {
  if (cancelAnim) cancelAnim();
  closePop();
  const before = game.log.length;
  const old = game;
  const live = liveUi(action.type !== 'end'); // прогноз и метки — до хода, чтобы не пропадали во время анимации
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
  if (frames && fly) flyCard(fly, () => animate(frames, before, live), () => {
    flashEvents(game.log.slice(before));
    renderAll();
  }, () => paintBoard(old, live(old, performance.now())));
  else if (frames) animate(frames, before, live);
  else {
    flashEvents(game.log.slice(before));
    renderAll();
  }
}

// Карта летит из руки на своё место на поле (решение владельца 07.12.2026), потом — анимация хода.
function flyCard({ type, from, to }, then, skip, repaint) {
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
  ], { duration: (480 * SLOW) / animSpeed, easing: 'ease-in-out', fill: 'forwards' });
  let over = false;
  const finish = (skipped) => {
    if (over) return;
    over = true;
    flyPaint = null;
    el.remove();
    cancelAnim = null;
    if (skipped) {
      document.body.classList.remove('busy');
      skip();
    } else then();
  };
  cancelAnim = () => finish(true);
  flyPaint = repaint; // пока карта летит, поле живёт
  anim.onfinish = () => finish(false);
  // страховка: если браузер не сообщил о конце полёта (вкладка в фоне и т. п.), ход не зависает
  setTimeout(() => finish(false), (480 * SLOW) / animSpeed + 200);
  renderHand(); // карта уже в полёте — из руки её убираем
}

// Проигрывает ход на поле, потом показывает итог. Нажатие на поле — сразу к итогу.
function animate(frames, before, live) {
  const steps = buildSteps(frames, game.log);
  const dpr = window.devicePixelRatio || 1;
  const g = $('board').getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  document.body.classList.add('busy');
  renderLog();
  cancelAnim = playSteps(steps, {
    g, C, dpr, lang, speed: animSpeed / SLOW,
    uiFor: live,
    onCaption: (text) => {
      $('overlay').className = '';
      fitOverlay([[text, []]]);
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

const ACT_H = 38; // ряд кнопок под картами на телефоне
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
    cell = (vh - 130) / (ROWS + 0.5 + COLS / 16); // + ряд прогноза вредителей под шкалой
  } else {
    // Телефон: всё окно — игра. Поле во всю ширину, если по высоте хватает места под карты.
    const cardW = Math.floor((vw - 8 - 4 * 4) / 5); // 5 карт в ряд, лишняя переносится
    root.setProperty('--card-w', `${cardW}px`);
    root.setProperty('--card-h', `${CARD_H}px`);
    root.setProperty('--act-h', `${ACT_H}px`);
    const headerH = document.querySelector('header').offsetHeight;
    const controlsH = CARD_H + 4 + 4 + ACT_H;
    const rest = headerH + 9 + 7 + controlsH + trackGeom(vw).h + trackGeom(vw).cw + 2;
    cell = Math.min(vw / COLS, (vh - rest) / (ROWS + 0.5));
  }
  applySize(snapCell(Math.max(16, cell), dpr, wide), wide, vw, dpr);
  if (!wide) fitPhone(vh, vw, dpr);
}

// Телефон, доводка по факту: низ кнопок должен быть не ниже низа экрана (полосы прогноза и света меняют высоту).
function fitPhone(vh = window.innerHeight, vw = document.documentElement.clientWidth || window.innerWidth, dpr = window.devicePixelRatio || 1) {
  for (let k = 0; k < 4; k++) {
    const over = $('controls').getBoundingClientRect().bottom + window.scrollY - vh;
    if (over <= 0 && over > -1) return;
    const c = snapCell(Math.max(16, Math.min(vw / COLS, C - over / (ROWS + 0.5))), dpr, false);
    if (c === C) break;
    applySize(c, false, vw, dpr);
  }
  // клетка меняется шагами в пиксель: если кнопки всё же ниже края экрана — ещё на шаг меньше
  if ($('controls').getBoundingClientRect().bottom + window.scrollY > vh) applySize(snapCell(Math.max(16, C - 1 / dpr + 0.001), dpr, false), false, vw, dpr);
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
  const pe = $('pests');
  pe.style.width = `${W}px`;
  pe.style.height = `${trackGeom(W).cw}px`;
  $('overlay').style.left = `${Math.round(C * 2)}px`;
  root.setProperty('--board-w', `${wide ? W : vw}px`);
}

// ---------------------------------------------------------------- отрисовка

function currentTargets() {
  if (!selected || game.phase !== 'player') return [];
  const type = game.cards[selected].type;
  return legalTargets(game, selected).map((t) => ({ t, r: targetRect(game, type, t, C) }));
}

// Общее для поля и анимации: сезон, движение, метки потерь и прогноз — кто ещё не пришёл, виден бледно.
function baseUi(st, now) {
  return {
    seasonName: cap(S.seasons[seasonOf(Math.min(st.turn, 32))]),
    waitLabel: S.waitShort,
    time: animSpeed && !stillMotion.matches ? now : 0, // огонь, дым, снег, дождь и существа двигаются
  };
}
function ghostItems() {
  const pp = pestPreview();
  if (!pp || !pp.after) return [];
  const seen = seenCards(); // закрытую карту поле не выдаёт
  const card = new Map(B.ents(pp.after).filter((e) => pp.cards.includes(e.card) && seen.has(e.card)).map((e) => [e.id, e.card]));
  return entPlacements($('board').getContext('2d'), pp.after, C).items.filter((it) => card.has(it.id)).map((it) => ({ ...it, card: card.get(it.id) }));
}
function liveUi(keepLost) {
  const items = ghostItems();
  const lost = keepLost ? recentLosses() : [];
  return (st, now = performance.now()) => {
    const left = new Set((st.fc && st.fc.debuffs) || []);
    return { ...baseUi(st, now), lost, ghosts: items.filter((it) => left.has(it.card)).map((it) => ({ ...it })) };
  };
}
let flyPaint = null;
function paintBoard(st, ui) {
  const dpr = window.devicePixelRatio || 1;
  const bg = $('board').getContext('2d');
  bg.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawBoard(bg, st, C, ui);
}

function drawAll() {
  if (cancelAnim) return; // идёт анимация — поле рисует она
  const dpr = window.devicePixelRatio || 1;
  const ui = {
    ...baseUi(game, performance.now()),
    targets: currentTargets().map((x) => x.r),
    options: game.phase === 'choice' ? game.pending.options.map((id) => cellRect(game, id, C)) : [],
    flash,
    info: info && info.cell ? cellRect(game, info.cell, C) : null,
    lost: recentLosses(),
    ghosts: ghostItems(),
  };
  paintBoard(game, ui);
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
  if (resized && !document.body.classList.contains('wide')) fitPhone(); // ещё раз, когда строки света и карты уже заполнены
  renderLog();
  // tree-v29 (решение владельца 22.12.2026): на телефоне размер поля зависит только от экрана — подгонка
  // идёт в layout() при смене размера окна, а не каждый ход (раньше поле прыгало, когда появлялись строки прогноза)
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
  if (game.boss) fx.push(`${S.bossNames[game.boss.type]}: ${bossShort()}`);
  if (game.moveBonus < 0) fx.push(E.frozen);
  if (game.moveBonus > 0) fx.push(E.extra);
  if (game.fx.ice === game.turn) fx.push(E.ice);
  // что держит рост ствола (рост — в начале следующего хода)
  const holders = [...new Set(B.ents(game).filter((e) => ['beaver', 'beetle', 'fungus', 'leafBeetle', 'vole'].includes(e.type) && e.born < game.turn).map((e) => e.type))];
  if (holders.length && game.phase !== 'over') fx.push(fmt(E.noGrow, { what: holders.map((t) => S.counts[t][0]).join(', ') }));
  if (game.phase !== 'over' && game.fc && game.fc.weather) fx.push(fmt(E.forecast, { what: S.names[weatherShown(game.cards[game.fc.weather].type, seasonOf(Math.min(game.turn, 32)))] }));
  $('effects').textContent = fx.join(' · ');
  renderPests();
  renderLight();
  const d = game.decks;
  $('decks').textContent = `${S.decks}: ${S.deckNames.buff} ${d.buff.length} · ${S.deckNames.debuff} ${d.debuff.length} · ${S.deckNames.leaf} ${d.leaf.length} · ${S.deckNames.branch} ${d.branch.length}`;

  let text = message;
  let short = '';
  if (game.phase === 'over') text = game.result === 'win' ? S.win : game.reason === 'noTrunk' ? S.loseNoTrunk : S.lose;
  else if (game.phase === 'choice') text = S.choosePrune;
  else if (info) {
    // подробности клетки — в окне; в строке подсказки только перечень
    text = info.cell ? info.short || info.text : info.text;
    short = info.short || '';
  }
  else if (selected) {
    const type = game.cards[selected].type;
    const has = legalTargets(game, selected).length;
    const rsn = has ? null : noTargetReason(game, selected);
    const why = has ? null : rsn === 'light' ? fmt(S.noWhy.light, { price: cardPrice(game, type), have: game.sap }) : S.noWhy[rsn];
    const where = has ? fmt(S.canPlace, { n: has }) : rsn === 'light' ? why : `${S.noTarget[0].toLowerCase()}${S.noTarget.slice(1)}${why ? `: ${why}` : ''}`;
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
  const popOpen = !$('pop').hidden;
  // 23.12.2026 (владелец: «текст ходит за рамку внизу»): плашка растёт под текст; если места мало — сначала
  // убираются строки эффектов, потом остаётся короткая строка, а полный текст — под картами
  const used = popOpen ? fitOverlay([['', fx], ['', []]]) : fitOverlay([[text, fx], [text, []], ...(short ? [[`${short} ${S.moreBelow}`, []]] : [])]);
  st.classList.toggle('full-hidden', popOpen || used < 2);
  $('banner').hidden = game.phase !== 'over';
  $('banner-text').textContent = game.result === 'win' ? S.win : game.reason === 'noTrunk' ? S.loseNoTrunk : S.lose;
  $('banner-new').textContent = S.newGame;
}

// Плашка над полем: берёт первый вариант [текст, эффекты], который помещается целиком; возвращает его номер.
// Последний вариант показывается полностью в любом случае — рамка растёт вместе с ним.
function fitOverlay(variants) {
  const ov = $('overlay');
  const max = C * 3;
  for (let i = 0; i < variants.length; i++) {
    const [t, fx] = variants[i];
    ov.textContent = '';
    if (t) richText(ov, t, lang);
    if (fx.length) {
      const f = document.createElement('div');
      f.className = 'fx';
      f.textContent = fx.join(' · ');
      ov.appendChild(f);
    }
    if (ov.offsetHeight <= max) return i;
  }
  return variants.length - 1;
}

// Свет: сколько есть, сколько придёт, хватит ли на рост ствола
function renderLight() {
  const SP = game.cfg.sap;
  const F = game.cfg.force;
  const el = $('light');
  el.textContent = '';
  if (!SP || !F) return;
  const E = S.effects;
  const leaves = B.allLeaves(game).length;
  const income = SP.base + Math.floor(SP.perLeaf * leaves);
  const coming = dropsComing(game).drops;
  const force = game.force || 0;
  const count = (icon, name, have, cap_, plus, title) => {
    const w = document.createElement('span');
    w.className = `cnt ${icon}`;
    w.append(iconCanvas(icon, 18));
    const b = document.createElement('b');
    b.textContent = `${name} ${have}/${cap_}`;
    w.append(b);
    if (plus) w.append(` +${plus}`);
    w.title = title;
    el.append(w);
    return w;
  };
  count('sun', E.light, game.sap, SP.cap, income, fmt(E.lightTitle, { base: SP.base, leaves, cap: SP.cap, grow: SP.grow }));
  const fw = count('drop', E.force, force, F.cap, coming, fmt(E.forceTitle, { cap: F.cap, free: F.free }));
  const key = `${force}|${coming}`;
  if (forceShown !== null && forceShown !== key && animSpeed && !stillMotion.matches) fw.classList.add('pulse');
  forceShown = key;
  // сколько клеток ствола вырастет в начале следующего хода и на сколько хватит света и силы
  if (game.phase === 'player' && game.trunk.length) {
    const h = game.trunk.length;
    const want = Math.min(goalHeight(game) - h, 1 + (B.entsOfType(game, 'worm').length ? 1 : 0));
    let sap = Math.min(SP.cap, game.sap + income);
    let f = Math.min(F.cap, force + coming);
    let can = 0;
    let lack = '';
    let needF = 0;
    for (let k = 0; k < want; k++) needF += forcePrice(game, h + k);
    while (can < want) {
      const p = forcePrice(game, h + can);
      if (f < p) { lack = E.lackForce; break; }
      if (sap < SP.grow) { lack = E.lackLight; break; }
      f -= p;
      sap -= SP.grow;
      can++;
    }
    const line = document.createElement('span');
    line.className = 'need' + (lack ? ' short' : '');
    const price = needF ? fmt(E.priceBoth, { light: SP.grow * want, drops: dropsPhrase(lang, needF) }) : fmt(E.priceLight, { light: SP.grow * want });
    line.textContent = `${want > 1 ? E.growTwo : E.growOne}: ${price} — ${!lack ? E.enough : can ? fmt(E.partly, { lack }) : lack}`;
    el.append(line);
  }
}
let forceShown = null;

// Что супер-дебаф сделает в конце этого хода — по тем же правилам, что в движке.
function bossShort() {
  const b = game.boss;
  const T = S.bossNow;
  const left = BOSS_ACTS - b.acts;
  if (b.type === 'beavers') {
    if (b.dam >= DAM_LOGS) return b.pond > 1 ? fmt(T.pond, { n: b.pond - 1 }) : T.pondLast;
    return fmt(T.dam, { n: b.dam, of: DAM_LOGS });
  }
  if (b.type === 'bear') return fmt(T.bear, { n: left, fed: b.fed });
  return fmt(T.crows, { n: left, k: b.n });
}
function bossNext() {
  const b = game.boss;
  const T = S.bossNow;
  const has = (...t) => B.entsOfType(game, ...t).length > 0;
  const bush = B.bush(game);
  const branch = B.allBranchCells(game).length > 0;
  const bark = game.trunk.some((x) => x.bark);
  if (b.type === 'beavers') {
    if (b.dam >= DAM_LOGS) return '';
    return bush?.hive ? T.hiveScares : bush ? T.eatBush : branch ? T.woodBranch : bark ? T.woodBark : T.woodTrunk;
  }
  if (b.type === 'bear') {
    if (has('apple', 'applesFallen', 'nutsFallen') || game.groundEggs) return b.fed ? T.fedLast : T.fedFirst;
    if (bush?.hive) return T.hiveBush;
    if (has('hive')) return T.hiveHollow;
    return has('worm', 'anthill', 'hedgehog', 'bush', 'grass') ? T.dig : bark ? T.bark : branch ? T.breakBranch : T.breakTrunk;
  }
  return has('owl') ? T.owlScares : fmt(T.crowsTake, { k: b.n });
}

// Значок — картинкой, а не холстом: холсты телефон очищает при входе в полноэкранный режим.
function iconCanvas(type, px) {
  const img = iconImg(CARD_ICON[type] || type, px, 'ic');
  return img || document.createElement('span');
}

function renderHand() {
  const hand = $('hand');
  hand.innerHTML = '';
  const playerPhase = game.phase === 'player';
  // tree-v29: на телефоне карты всегда в один ряд — больше пяти сжимаются, высота блока не меняется
  if (!document.body.classList.contains('wide')) {
    const vw = document.documentElement.clientWidth || window.innerWidth;
    const n = Math.max(5, game.hand.length);
    document.documentElement.style.setProperty('--card-w', `${Math.floor((vw - 8 - 4 * (n - 1)) / n)}px`);
    hand.classList.toggle('tight', n > 5);
  }
  for (const id of game.hand) {
    const type = game.cards[id].type;
    const btn = document.createElement('button');
    btn.className = 'card';
    btn.dataset.card = id;
    if (id === selected) btn.classList.add('sel');
    const playable = playerPhase && legalTargets(game, id).length > 0;
    if (!playable) btn.classList.add('dim');
    // длинное название («Дождевые черви») на телефоне в две строки — иконка чуть меньше, чтобы текст не вылезал
    btn.appendChild(iconCanvas(type, document.body.classList.contains('wide') ? 32 : S.names[type].length > 11 ? 22 : 28));
    const label = document.createElement('span');
    label.textContent = S.names[type].replace(/^(Wood|Hedge)(?=pecker|hog)/, '$1\u00AD').replace(/^Мура(?=вейник)/, 'Мура\u00AD'); // мягкий перенос на узкой карте
    btn.appendChild(label);
    if (game.cfg.sap) {
      const pr = cardPrice(game, type);
      const bd = document.createElement('i');
      bd.className = 'price' + (game.sap < pr ? ' short' : '');
      bd.append(iconCanvas('sun', 11));
      bd.append(String(pr));
      bd.title = `${S.effects.light}: ${pr}`;
      btn.appendChild(bd);
    }
    btn.disabled = !playerPhase;
    btn.onclick = () => {
      closePop();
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
    const idle = !g.hungry && waitingEnts(game).some((e) => e.type === g.type && e.idle);
    const doing = idle ? S.entNow.idle : (g.n > 1 ? S.pestDoingMany : S.pestDoing)[job] || S.waitDoes[g.type];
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
    if (game.boss) parts.push(S.bossNames[game.boss.type]);
    for (const e of B.ents(game)) if (e.at === 'root' || e.at === 'bush') parts.push(N[e.type] || e.type);
    for (const e of bushBeavers(game)) parts.push(N[e.type] || e.type);
    if (game.groundEggs) parts.push(fmt(S.pop.groundEggs, { n: game.groundEggs }));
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
  if (e.idle) return W.idle;
  if (e.type === 'fungus') return W.fungus;
  if (e.type === 'leafBeetle') return W.leafBeetle;
  if (e.type === 'apple') return W.apple;
  if (e.type === 'hive') return W.hive;
  if (e.type === 'bee' && e.slot === 'hollow') return W.beeHollow;
  if (e.type === 'crow') return W.crow;
  if (e.type === 'eagle') return e.in ? W.eagleNest : e.guard ? W.eagleGuard : '';
  if (e.type === 'cuckoo' && e.slot === 'hollow') return W.cuckooHollow;
  if (e.type === 'crowChick' || e.type === 'eagleChick') return W[e.type];
  if (e.type === 'crowEgg' || e.type === 'eagleEgg') return W.youngEgg;
  if (e.type === 'caterpillarGreen' || e.type === 'caterpillarBlack') return `${S.pestDoing[e.hang != null ? (e.cocoon ? 'cocoon' : 'caterpillarHang')   : e.hungry ? 'hungry' : e.type]}; ${W.caterpillar}`;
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
  let cell = cellAt(game, px, py, C);
  // супер-дебаф выше клетки: нажатие на его верх — тоже он
  if (!cell && game.boss && entPlacements($('board').getContext('2d'), game, C).items.some((it) => it.boss && px >= it.x && px < it.x + it.size && py >= it.y)) cell = 'root';
  selected = null;
  // в ряду «У ствола» — какое именно существо нажато
  let strip = null;
  if (cell === 'strip') {
    const pl = entPlacements($('board').getContext('2d'), game, C, S.waitShort);
    const hit = pl.items.find((it) => it.cnt === 'strip' && px >= it.x - 3 && px < it.x + it.size + 3);
    if (hit) strip = `${hit.type}|${hit.hungry ? 1 : 0}`;
  }
  const same = info && info.cell === cell && info.strip === strip;
  info = cell && !same ? { cell, strip, text: describeCell(cell), short: describeCell(cell, true) } : null;
  if (info) openPop(cell, strip, px, py);
  else closePop();
  renderStatus();
  renderHand();
  drawAll();
}

// ---------------------------------------------------------------- окно «что здесь»

function closePop() {
  const p = $('pop');
  if (p) p.hidden = true;
}

// Строки окна: значок, название, что делает сейчас, общее описание.
function popRows(cellId, strip) {
  const N = S.names;
  const P = S.pop;
  const rows = [];
  const about = (t) => S.desc[t] || S.debuffDo[t] || S.about[t] || '';
  const hiveBush = (e) => e.type === 'bush' && e.hive;
  const entRow = (e, n = 1) => ({
    icon: hiveBush(e) ? 'bushHive' : CARD_ICON[e.type] || (e.type === 'nutsFallen' ? 'nut' : e.type === 'applesFallen' ? 'appleFallen' : e.type),
    name: n > 1 ? countPhrase(lang, e.type, n) : hiveBush(e) ? P.bushHive : N[e.type] || e.type,
    now: e.hungry ? S.debuffDo.hungry : hiveBush(e) ? P.bushHiveNote : entNote(e),
    about: e.hungry ? '' : about(e.type),
    drive: game.phase === 'player' && game.cfg.drive && canDrive(e.type) ? { id: e.id, cost: game.cfg.drive.cost } : null,
  });
  if (cellId === 'strip') {
    for (const g of waitingGroups(game)) {
      const key = `${g.type}|${g.hungry ? 1 : 0}`;
      if (strip && key !== strip) continue;
      const e = waitingEnts(game).find((x) => x.type === g.type && !!x.hungry === !!g.hungry);
      if (e) rows.push(entRow(e, g.n));
    }
    return { title: P.strip, rows };
  }
  if (cellId === 'root' || cellId === 'bush') {
    if (game.boss) {
      const D = { beavers: 'beaver', bear: 'bossBear', crows: 'crow' };
      rows.push({
        icon: D[game.boss.type], name: S.bossNames[game.boss.type], now: [bossShort(), bossNext()].filter(Boolean).join('. '), about: S.bossAbout[game.boss.type],
        drive: game.phase === 'player' ? { id: 'boss', cost: game.cfg.drive.boss } : null,
      });
    }
    const wait = new Set(waitingEnts(game).map((e) => e.id));
    for (const e of B.ents(game)) if ((e.at === 'root' || e.at === 'bush') && !wait.has(e.id) && e.type !== 'beaver') rows.push(entRow(e));
    for (const e of bushBeavers(game)) rows.push(entRow(e));
    if (game.groundEggs) rows.push({ icon: 'egg', name: fmt(P.groundEggs, { n: game.groundEggs }), now: '', about: S.about.groundEgg });
    return { title: P.root, rows };
  }
  const t = B.trunkCell(game, cellId);
  const b = B.branchCell(game, cellId);
  const loc = B.locate(game, cellId);
  const title = loc ? placeText(S, loc).replace(/^./, (c) => c.toUpperCase()) : '';
  if (t) {
    rows.push({ icon: 'cardTrunk', name: N.trunk, now: fmt(P.trunkCell, { h: game.trunk.length, of: goalHeight(game) }), about: '' });
    if (t.bark) rows.push({ icon: 'cardBark', name: N.bark, now: P.barkNote, about: '' });
    if (t.hollow) rows.push({ icon: 'hollow', name: N.hollow, now: fmt(P.hollowNote, { n: t.hollow.nuts || 0 }), about: S.about.hollow });
  }
  if (b) {
    const locked = B.entsAt(game, cellId).some((e) => e.type === 'caterpillarGreen' || e.type === 'caterpillarBlack')
      || (loc && game.trunk[loc.i][loc.side].some((c) => B.entsAt(game, c.id).some((e) => e.type === 'caterpillarGreen' || e.type === 'caterpillarBlack')));
    rows.push({ icon: 'branch', name: fmt(P.branchCell, { k: loc.k + 1 }), now: locked ? P.branchLocked : '', about: '' });
    if (b.leafTop) rows.push({ icon: 'leafTop', name: P.leafTop, now: P.leafNote, about: '' });
    if (b.leafBottom) rows.push({ icon: 'leafBottom', name: P.leafBottom, now: P.leafNote, about: '' });
  }
  // предметы, потом то, что в них, потом существа
  // кто стоит в ряду «У ствола» или ест куст — показан там, здесь не повторяем
  const elsewhere = new Set([...waitingEnts(game), ...bushBeavers(game)].map((e) => e.id));
  const here = B.entsAt(game, cellId).filter((e) => !elsewhere.has(e.id));
  const objs = here.filter((e) => !e.in && !LIVING.has(e.type));
  for (const o of objs) {
    rows.push(entRow(o));
    for (const x of B.contents(game, o.id)) rows.push(entRow(x));
  }
  for (const e of here) {
    if (objs.includes(e) || (e.in && objs.some((o) => o.id === e.in))) continue;
    rows.push(entRow(e));
  }
  return { title, rows };
}

function openPop(cellId, strip, px, py) {
  const p = $('pop');
  const { title, rows } = popRows(cellId, strip);
  p.innerHTML = '';
  const head = document.createElement('div');
  head.className = 'pt';
  const h = document.createElement('span');
  h.textContent = title;
  const x = document.createElement('button');
  x.type = 'button';
  x.className = 'px';
  x.textContent = '×';
  x.title = S.pop.close;
  x.setAttribute('aria-label', S.pop.close);
  x.onclick = (ev) => {
    ev.stopPropagation();
    info = null;
    closePop();
    renderStatus();
    drawAll();
  };
  head.append(h, x);
  p.appendChild(head);
  if (!rows.length) {
    const e = document.createElement('div');
    e.className = 'pab';
    e.textContent = S.pop.empty;
    p.appendChild(e);
  }
  for (const r of rows) {
    const row = document.createElement('div');
    row.className = 'pr';
    const img = iconImg(r.icon, 24);
    if (img) row.appendChild(img);
    const tx = document.createElement('div');
    const nm = document.createElement('div');
    nm.className = 'pn';
    nm.textContent = r.name;
    tx.appendChild(nm);
    if (r.now) {
      const nw = document.createElement('div');
      nw.className = 'pnow';
      richText(nw, r.now, lang, [r.icon]);
      tx.appendChild(nw);
    }
    if (r.about && r.about !== r.now) {
      const ab = document.createElement('div');
      ab.className = 'pab';
      richText(ab, r.about, lang, [r.icon]);
      tx.appendChild(ab);
    }
    if (r.drive) {
      const ok = driveList(game).some((d) => d.id === r.drive.id);
      const bt = document.createElement('button');
      bt.type = 'button';
      bt.className = 'drive';
      bt.disabled = !ok;
      bt.append(iconCanvas('drop', 14), fmt(S.pop.drive, { n: r.drive.cost }));
      if (!ok) bt.append(` — ${fmt(S.pop.driveShort, { n: game.force || 0 })}`);
      bt.onclick = (ev) => {
        ev.stopPropagation();
        act({ type: 'drive', id: r.drive.id });
      };
      tx.appendChild(bt);
    }
    row.appendChild(tx);
    p.appendChild(row);
  }
  // окно не закрывает нажатую клетку: клетка внизу — окно сверху, и наоборот
  p.hidden = false;
  const H = $('board').clientHeight;
  const W = $('board').clientWidth;
  const w = Math.min(W - 8, 340);
  p.style.width = `${w}px`;
  // окно растёт под весь текст; прокрутка — только если текст выше самого поля
  p.style.maxHeight = `${Math.round(H - 8)}px`;
  p.style.left = `${Math.round(Math.max(4, Math.min(W - w - 4, px - w / 2)))}px`;
  const r = cellRect(game, cellId, C) || { y: py, h: C };
  if (r.y + r.h / 2 > H / 2) {
    p.style.top = '4px';
    p.style.bottom = '';
  } else {
    p.style.top = '';
    p.style.bottom = `${Math.max(4, $('board-wrap').clientHeight - H + 4)}px`;
  }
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
  const fw = !w && game.phase !== 'over' && n === game.turn && game.fc && game.fc.weather ? weatherShown(game.cards[game.fc.weather].type, season) : null;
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
    closePop();
    info = null;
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
  // Полноэкранный режим, возврат в приложение: телефон мог очистить холсты и поменять размер окна не сразу —
  // заново рисуем спрайты и пересчитываем раскладку, и ещё раз чуть позже.
  const refresh = () => {
    clearSpriteCache();
    clearIconCache();
    renderAll(true);
  };
  const later = () => {
    for (const ms of [150, 500, 1200]) setTimeout(refresh, ms);
  };
  document.addEventListener('fullscreenchange', later);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && later());
  window.addEventListener('pageshow', (e) => e.persisted && later());
  $('board').addEventListener('contextrestored', refresh);
  $('track').addEventListener('contextrestored', refresh);
}

bind();
load();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}


// Живое поле: пока горит пожар, огненное кольцо или дым — огонь мерцает (решение владельца 07.12.2026).
// 12-й круг: и всегда — падает снег, идёт дождь, летят листья (погода и сезон на фоне).
// Анимации выключены (⏸) или система просит меньше движения — фон стоит на месте.
setInterval(() => {
  if (flyPaint && !document.hidden) flyPaint();
  if (cancelAnim || document.hidden || !game || game.phase === 'over') return;
  if (!animSpeed || stillMotion.matches) {
    if (game.fx.wildfire || game.fx.fireRing || game.fx.smoke) drawAll();
    return;
  }
  drawAll();
}, 66);
