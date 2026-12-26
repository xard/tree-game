// Движок «Дерева». Ни одной ссылки на DOM/canvas.
// Публичное API: createGame(seed), applyAction(state, action) → новый state, legalTargets(state, cardId).
// Действия: {type:'play', card, target} | {type:'discard', card} | {type:'end'} | {type:'choose', target}.
// Все правила — по tree-game-spec.md (разделы 2–9) и ответам владельца в разделе 11.
// Места, где спецификация молчит и выбрано разумное поведение, помечены // TODO(spec ...).

import { rand, randInt, hashSeed } from './rng.js';
import {
  DECKS, LIVING, CATERPILLARS, TURNS, TRUNK_MAX, BRANCH_LEN, MAX_BRANCHES, HAND_MAX, SEASONS, seasonOf, weatherShown, SEASONAL, HOG_TURNS,
} from './cards.js';
import * as B from './board.js';

// ---------------------------------------------------------------- создание

export function createGame(seed, opts = {}) {
  const s = {
    v: 1,
    seed: String(seed),
    rng: hashSeed(seed),
    turn: 1,
    phase: 'player', // player | choice | over
    ph: 'grow', // часть хода — для журнала
    result: null, // win | lose
    seq: 0,
    cardSeq: 0,
    cards: {},
    decks: {},
    discard: {},
    hand: [],
    trunk: [],
    ents: {},
    track: [],
    boost: { buff: null, debuff: null },
    moveBonus: 0,
    fx: { wildfire: false, smoke: false, fireRing: false, snakeFast: false, ice: 0 },
    pending: null,
    // Прогноз погоды (решение владельца 08.12.2026): погода хода известна заранее;
    // раз за ход её можно сменить, отдав любую карту с руки.
    fc: { weather: null },
    sap: 0, // опыт 15-го круга: сок дерева
    fcNext: null, // опыт 15-го круга: вредители следующего хода
    groundEggs: 0, // яйца на земле у корня (решение владельца 10.12.2026)
    log: [],
    noLog: !!opts.noLog,
    stats: { played: {}, drawn: {}, events: {} },
    // Баланс (Q-37, решения 03.12.2026): ствол не растёт, пока на дереве вредитель или идёт пожар;
    // первые 3 хода тихие (без дебафов и пожара); голодный дебаф грызёт ствол;
    // дебафов 1 за ход весной и 2 — с лета. Симулятор может подставить другие настройки для опытов.
    cfg: {
      // дебафов за ход (весна, лето, осень, зима): 5-5-5-5 — 10-й круг, решение владельца 12.12.2026 (было 4-4-5-5)
      growthBlock: ['pest', 'fire'], debuffs: [5, 5, 6, 6], beeBush: true, // tree-v33 (решение владельца 23.12.2026): 5-5-6-6 и пчела на кусте; было 5-5-5-5 (17.12.2026)
      calmTurns: 2, hungry: true,
      // Яйца на землю (решение владельца 10.12.2026): птица, сидящая в гнезде, каждый ход несёт яйцо, оно падает.
      // Полёвка и змея съедают одно и уходят; бобр и медведь — два и уходят, при одном съедают его и ход стоят.
      eggFall: true, eggOne: ['vole', 'snake'], eggTwo: ['bear'], // tree-v32: бобр травоядный — яйца не ест
      // 10-й круг (решения владельца 10.12.2026): обе ветки клетки длиной от 2 принимают удар; белка роняет орех каждый ход;
      // зимний гололёд на один ход не пускает этих зверей снизу.
      shieldLen: 2, nutEach: true, iceBlock: ['beaver', 'bear', 'moose', 'snake', 'wolf'],
      // 11-й круг (решения владельца 14.12.2026): ствол растёт на 2, если у 3 клеток ствола есть ветка слева и у 3 — справа;
      // дождь весной и летом растит ствол на 2 клетки (было 1).
      crownLen: 3, crownCount: 2, rainGrow: 2, // пышная крона: 2 ветки по 3 клетки (18.12.2026)
      pestForecast: true, // 14-й круг (решение владельца 16.12.2026): вредители этого хода вытягиваются в начале хода и видны игроку
      // 13-й круг (решение владельца 16.12.2026): осенью кора приходит вдвое чаще
      autumnBark: 2,
      startTrunk: 0, blockMinTrunk: 0, deckExtra: null, blockPests: null, fireTurns: 2, // весенний пожар гаснет сам после 2 ходов — решение владельца 07.12.2026
      ...(opts.cfg || {}),
    },
  };
  for (const [deck, base] of Object.entries(DECKS)) {
    s.decks[deck] = [];
    s.discard[deck] = [];
    const comp = { ...base };
    for (const [type, n] of Object.entries(s.cfg.deckExtra?.[deck] || {})) comp[type] = (comp[type] || 0) + n; // опыт Q-37
    for (const [type, count] of Object.entries(comp)) {
      for (let i = 0; i < count; i++) {
        const id = 'c' + ++s.cardSeq;
        s.cards[id] = { type, deck };
        s.decks[deck].push(id);
      }
    }
  }
  for (let k = 0; k < s.cfg.startTrunk; k++) {
    const c = draw(s, 'trunk');
    s.trunk.push({ id: 't' + ++s.seq, card: c, bark: null, hollow: null, L: [], R: [] });
  }
  startTurn(s);
  return s;
}

// ---------------------------------------------------------------- служебное

// Снимки для анимации: интерфейс может попросить вызывать функцию после каждого шага
// (рост, раздача, ход каждого существа, каждый дебаф, погода, конец хода). На правила не влияет.
let tracer = null;
export function setTracer(fn) {
  tracer = fn;
}
function cp(s) {
  if (tracer) tracer(s);
}

// Запись журнала. ph — часть хода (рост, раздача, игрок, существа, дебаф, погода, конец),
// pos — где на дереве это было в момент события (для журнала и меток на поле).
function log(s, type, data = {}) {
  s.stats.events[type] = (s.stats.events[type] || 0) + 1;
  if (s.noLog) return null;
  const e = { type, turn: s.turn, ph: s.ph, ...data };
  if (e.cell && !e.pos) e.pos = where(s, e.cell);
  s.log.push(e);
  return e;
}

function where(s, cellId) {
  const l = B.locate(s, cellId);
  if (!l) return null;
  return l.kind === 'branch' ? { kind: 'branch', row: l.row, side: l.side, k: l.k } : { kind: l.kind, row: l.row };
}

function bump(map, key) {
  map[key] = (map[key] || 0) + 1;
}

// Q-38: пустая колода замешивается заново из своего отбоя.
function refill(s, deck) {
  if (!s.decks[deck].length && s.discard[deck].length) {
    s.decks[deck] = s.discard[deck];
    s.discard[deck] = [];
    log(s, 'reshuffle', { deck });
  }
}

function draw(s, deck, weights) {
  refill(s, deck);
  const d = s.decks[deck];
  if (!d.length) return null;
  let idx;
  if (weights) {
    const w = d.map((id) => weights[s.cards[id].type] || 1);
    let r = rand(s) * w.reduce((a, b) => a + b, 0);
    idx = 0;
    while (r >= w[idx]) r -= w[idx++];
  } else {
    // 12-й круг: карты не к сезону не приходят, пока в колоде есть другие
    const ok = d.map((id, k) => k).filter((k) => { const m = SEASONAL[s.cards[d[k]].type]; return !m || m.includes(seasonOf(s.turn)); });
    const pool = ok.length && ok.length < d.length ? ok : d.map((id, k) => k);
    const ab = s.cfg.autumnBark && seasonOf(s.turn) === 'autumn' ? s.cfg.autumnBark : 1;
    if (ab !== 1) {
      const w = pool.map((k) => (s.cards[d[k]].type === 'bark' ? ab : 1));
      let r = rand(s) * w.reduce((a, b) => a + b, 0); let j = 0;
      while (r >= w[j]) r -= w[j++];
      idx = pool[j];
    } else idx = pool[randInt(s, pool.length)];
  }
  return d.splice(idx, 1)[0];
}

function takeFromDeck(s, deck, type, allowRefill = true) {
  let i = s.decks[deck].findIndex((id) => s.cards[id].type === type);
  if (i < 0 && allowRefill) {
    const j = s.discard[deck].findIndex((id) => s.cards[id].type === type);
    if (j >= 0) {
      s.decks[deck].push(s.discard[deck].splice(j, 1)[0]);
      i = s.decks[deck].length - 1;
    }
  }
  return i >= 0 ? s.decks[deck].splice(i, 1)[0] : null;
}

// «Замешать в колоду» / «в отбой». Жетоны (deck === null) просто исчезают.
function cardTo(s, cardId, dest) {
  if (!cardId) return;
  const c = s.cards[cardId];
  if (!c || !c.deck) return;
  (dest === 'discard' ? s.discard : s.decks)[c.deck].push(cardId);
}

function tokenCard(s, type) {
  const id = 'k' + ++s.cardSeq;
  s.cards[id] = { type, deck: null };
  return id;
}

function give(s, cardId, why) {
  if (!cardId) return;
  s.hand.push(cardId);
  log(s, 'gain', { what: s.cards[cardId].type, card: cardId, why });
}

function addEnt(s, type, at, extra = {}) {
  const id = 'e' + ++s.seq;
  const e = { id, type, at, born: s.turn, seq: s.seq, card: null, ...extra };
  s.ents[id] = e;
  return e;
}

// via — вместе с чем пропало: 'trunk' (клетка ствола), 'branch' (клетка ветки), 'bush' (куст), 'eaten' (сам куст съеден).
function removeEnt(s, id, dest, cause, via = null) {
  const e = s.ents[id];
  if (!e) return;
  for (const c of B.contents(s, id)) removeEnt(s, c.id, dest, cause, via);
  if (e.type === 'bush') {
    for (const c of B.ents(s).filter((x) => x.at === 'bush')) removeEnt(s, c.id, dest, cause, 'bush');
  }
  delete s.ents[id];
  cardTo(s, e.card, dest);
  log(s, 'removed', { what: e.type, id, cell: e.at, dest, cause, via });
}

// Потеря клеток ветки с k-й наружу. Клетки ветки всегда возвращаются в колоду веток,
// содержимое — в dest.
function removeBranchFrom(s, i, side, k, dest, cause, via = null) {
  const br = s.trunk[i][side];
  // снаружи внутрь; клетки вырезаются в конце, чтобы журнал успел записать, где всё было
  for (let j = br.length - 1; j >= k; j--) {
    const b = br[j];
    cardTo(s, b.leafTop, dest);
    cardTo(s, b.leafBottom, dest);
    for (const e of B.entsAt(s, b.id)) removeEnt(s, e.id, dest, cause, via || 'branch');
    cardTo(s, b.card, 'deck');
    log(s, 'branchCellLost', { cell: b.id, cause, via, pos: { kind: 'branch', row: i + 1, side, k: j } });
  }
  br.splice(k);
}

// Q-11: если что-то должно убрать клетку ветки, вместо неё убирается лист.
function shieldWithLeaf(s, b, cause) {
  const slot = b.leafTop ? 'leafTop' : b.leafBottom ? 'leafBottom' : null;
  if (!slot) return false;
  cardTo(s, b[slot], 'deck');
  b[slot] = null;
  log(s, 'leafShield', { cell: b.id, cause });
  return true;
}

// Потеря целой ветки. С защитой листьями: идём от ствола наружу, клетка с листом
// теряет лист и остаётся, первая клетка без листа теряется вместе со всем, что дальше.
// TODO(spec Q-11): порядок «от ствола наружу» при потере целой ветки — выбран движком.
function loseBranch(s, i, side, dest, cause, leafProtect = true) {
  const br = s.trunk[i][side];
  if (!leafProtect) return removeBranchFrom(s, i, side, 0, dest, cause);
  for (let k = 0; k < br.length; k++) {
    if (shieldWithLeaf(s, br[k], cause)) continue;
    removeBranchFrom(s, i, side, k, dest, cause);
    break;
  }
}

// Потеря клетки ствола: всё выше проседает на одну клетку (Q-4а).
// Всё, что было на клетке и её ветках, — в отбой; сами клетки — в свои колоды (Q-4б).
function loseTrunkCell(s, i, cause, exempt = []) {
  const t = s.trunk[i];
  // сначала сама потеря, потом — что ушло вместе с клеткой (так журнал читается по порядку)
  log(s, 'trunkLost', { cell: t.id, row: i + 1, cause, pos: { kind: 'trunk', row: i + 1 } });
  removeBranchFrom(s, i, 'L', 0, 'discard', cause, 'trunk');
  removeBranchFrom(s, i, 'R', 0, 'discard', cause, 'trunk');
  for (const e of B.entsAt(s, t.id)) if (!exempt.includes(e.id)) removeEnt(s, e.id, 'discard', cause, 'trunk');
  cardTo(s, t.bark, 'discard');
  s.trunk.splice(i, 1);
  cardTo(s, t.card, 'deck');
}

// Удар по клетке ствола с защитой (раздел 9): кора → полные ветки (сначала левая,
// потом правая) → сама клетка. Ветки защищают только от бобра и медведя (Q-5).
function hitTrunk(s, i, cause, { branchesProtect = false, causeId = null } = {}) {
  const t = s.trunk[i];
  if (t.bark) {
    cardTo(s, t.bark, 'deck');
    t.bark = null;
    log(s, 'barkShield', { cell: t.id, cause });
    return 'bark';
  }
  if (branchesProtect && branchShield(s, i, cause)) return 'branch';
  loseTrunkCell(s, i, cause, causeId ? [causeId] : []);
  return 'cell';
}

function branchShield(s, i, cause) {
  const t = s.trunk[i];
  const n = s.cfg.shieldLen || 3; // 10-й круг: хватает двух клеток с каждой стороны
  if (!(t.shielding || (t.L.length >= n && t.R.length >= n))) return false;
  t.shielding = true;
  for (const side of ['L', 'R']) {
    if (t[side].length) {
      log(s, 'branchShield', { cell: t.id, side, cause });
      loseBranch(s, i, side, 'discard', cause, true);
      return true;
    }
  }
  return false;
}

// Тьма (tree-v29, решение владельца 22.12.2026): свет сразу убывает; на поле — тёмное «−N свет».
function darken(s, n, cause, cell = null) {
  if (!s.cfg.sap) return;
  const lost = Math.min(n, Math.max(0, s.sap));
  s.sap -= lost;
  log(s, 'dark', { n, lost, cause, cell: cell || undefined });
}

function finish(s, result, reason = null) {
  s.phase = 'over';
  s.result = result;
  s.reason = reason;
  log(s, 'gameOver', { result, reason });
}

// ---------------------------------------------------------------- капли силы, закрытые карты (26.12.2026)

// Приманка: карта вредителя открывается, если на поле есть то, за чем он идёт. Возвращает, что его манит.
export function baitFor(s, ty) {
  const first = (...x) => x.find((k) => B.entsOfType(s, k).length > 0) || null;
  const nest = () => (emptyNests(s).length > 0 ? 'nest' : null);
  const eggs = () => (s.groundEggs > 0 ? 'egg' : null);
  switch (ty) {
    case 'bear': return (B.bush(s)?.hive ? 'hive' : null) || first('hive', 'apple', 'applesFallen') || eggs();
    case 'moose': return first('bush', 'apple', 'applesFallen');
    case 'beaver': return first('bush');
    case 'vole': return first('worm', 'nutsFallen', 'applesFallen') || eggs();
    case 'boar': return first('worm', 'nutsFallen', 'applesFallen', 'grass', 'vole');
    case 'fox': return first('vole', 'hedgehog') || eggs();
    case 'snake': return eggs();
    case 'crow': return nest() || first('apple', 'nutsFallen');
    case 'eagle': case 'cuckoo': return nest();
    default: return null;
  }
}

// Карты вредителей закрыты. Их открывают сова (все) и приманки (тех, кого манят). Открытая карта больше не закрывается.
function revealFc(s) {
  const m = s.cfg.fcHide;
  if (!m || !s.fc?.debuffs) return;
  const seen = new Set(s.fc.seen || []);
  const owl = m.owl && B.entsOfType(s, 'owl').length > 0;
  for (const c of s.fc.debuffs) {
    if (seen.has(c)) continue;
    const what = s.cards[c].type;
    const by = owl ? 'owl' : m.bait ? baitFor(s, what) : null;
    if (!by) continue;
    seen.add(c);
    log(s, 'reveal', { what, by, card: c });
  }
  s.fc.seen = [...seen];
}

// Встречи: жители дерева помогли друг другу. Каждая даёт каплю силы, вторая и дальше за ход — ещё по одной.
const LINKS = ['pollinate', 'hiveAppears', 'birdEats', 'woodpeckerEats', 'squirrelEatsFungus', 'hedgehogEats', 'hedgehogChases', 'owlEats', 'beeScaresBush', 'chickOut', 'birdLaysEgg', 'bossFed', 'bossScared'];
export const MEETINGS = new Set(LINKS);
const linkSum = (s) => LINKS.reduce((n, k) => n + (s.stats.events[k] || 0), 0);
// сколько встреч случилось с начала этого хода и сколько капель они дадут
export function dropsComing(s) {
  if (!s.cfg.force) return { meetings: 0, drops: 0 };
  const n = linkSum(s) - (s.linkBase || 0);
  return { meetings: n, drops: n + (s.cfg.force.chain ? Math.max(0, n - 1) : 0) };
}
function gainForce(s) {
  const F = s.cfg.force;
  if (!F) return;
  const { meetings, drops } = dropsComing(s);
  s.linkBase = linkSum(s);
  const was = s.force ?? F.start ?? 0;
  s.force = Math.min(F.cap, was + drops);
  if (drops) log(s, 'force', { meetings, n: s.force - was, over: was + drops - s.force, have: s.force });
}
// цена следующей клетки ствола в каплях; h — сколько клеток уже есть
export function forcePrice(s, h = s.trunk.length) {
  const F = s.cfg.force;
  if (!F || h < F.free) return 0;
  let c = 1;
  for (const [from, price] of F.tiers || []) if (h >= from) c = price;
  return c;
}
export const goalHeight = (s) => s.cfg.tall || TRUNK_MAX;

// ---------------------------------------------------------------- ход

function startTurn(s) {
  gainForce(s);
  if (s.boss === undefined) s.boss = null;
  if (s.cfg.bosses && !s.bossPlan) {
    const A = s.cfg.bossAt;
    s.bossPlan = { beavers: A.beavers + randInt(s, 3), bear: A.bear + randInt(s, 4), crows: A.crows + randInt(s, 4) };
  }
  s.ph = 'grow';
  if (s.turn === 25) {
    // конец осени: дым и быстрая змея заканчиваются
    if (s.fx.smoke || s.fx.snakeFast) log(s, 'autumnOver');
    s.fx.smoke = false;
    s.fx.snakeFast = false;
  }
  // 1. Рост
  // опыт 15-го круга: сок — листья дают сок в начале хода; каждая клетка роста ствола стоит сок
  const SP = s.cfg.sap;
  if (SP) {
    // tree-v29 (решение владельца 22.12.2026): зима — короткий день, свет +3 вместо +4
    const base = seasonOf(s.turn) === 'winter' && SP.winterBase != null ? SP.winterBase : SP.base;
    s.sap = Math.min(SP.cap ?? 99, s.sap + (s.turn === 1 ? SP.start ?? 0 : 0) + base + Math.floor(SP.perLeaf * B.allLeaves(s).length) + Math.floor((SP.perBranch || 0) * B.allBranchCells(s).length));
    // тьма: трутовик на стволе, листоед на ветке, осенний дым — по −1 свету каждый ход
    for (const e of B.ents(s).sort((a, b) => a.seq - b.seq)) if (e.type === 'fungus' || e.type === 'leafBeetle') darken(s, 1, e.type, e.at);
    if (s.fx.smoke) darken(s, 1, 'smoke');
  }
  const blocked = growthBlocked(s) || (SP && s.trunk.length && s.sap < SP.grow ? 'sap' : null);
  if (blocked) log(s, 'growBlocked', { why: blocked, pests: blocked === 'pest' ? pestList(s) : undefined });
  else {
    growTrunk(s);
    if (bigCrown(s)) growTrunk(s, 'crown');
    // 13-й круг: черви рыхлят землю — через ход после выкладки ствол растёт на 1 клетку больше, черви уходят
    const w = B.entsOfType(s, 'worm')[0];
    if (w && w.born < s.turn) { growTrunk(s, 'worm'); removeEnt(s, w.id, 'deck', 'done'); log(s, 'wormDone'); }
  }
  cp(s);
  if (s.trunk.length >= goalHeight(s)) return finish(s, 'win', 'grown');
  // 2. Раздача: 1 ветка + 2 бафа (Q-1)
  s.ph = 'deal';
  give(s, draw(s, 'branch'), 'deal');
  give(s, draw(s, 'buff', s.boost.buff), 'deal');
  give(s, draw(s, 'buff', s.boost.buff), 'deal');
  s.boost.buff = null;
  // прогноз: погода этого хода вытягивается сейчас и видна игроку
  s.fc = { weather: drawWeather(s) }; // сменить погоду нельзя — решение владельца 08.12.2026 (7-й круг)
  // 14-й круг (решение владельца 16.12.2026): дым в прогнозе действует с начала хода — вредители этого хода уже не садятся
  if (s.fc.weather && s.cards[s.fc.weather].type === 'wildfire' && seasonOf(s.turn) === 'autumn') s.fx.smoke = true;
  // 14-й круг (решение владельца 16.12.2026): прогноз вредителей — их карты вытягиваются сейчас и видны игроку
  if (s.cfg.pestForecast) {
    if (s.cfg.forecast2) {
      // опыт 15-го круга: прогноз на 2 хода — вредители следующего хода вытянуты заранее
      s.fc.debuffs = s.fcNext ? s.fcNext : drawPestForecast(s, s.turn, []);
      s.fcNext = drawPestForecast(s, s.turn + 1, s.fc.debuffs);
      s.fc.next = s.fcNext;
    } else s.fc.debuffs = drawPestForecast(s);
  }
  revealFc(s);
  s.phase = 'player';
  cp(s);
}

// Пышная крона (решение владельца 18.12.2026): на дереве есть 2 ветки длиной от 3 клеток, с любых сторон, —
// ствол растёт на 2 клетки за ход в любой сезон. (В 11-м круге было: у 3 клеток ветка слева и у 3 — справа.)
export function bigCrown(s) {
  const len = s.cfg.crownLen;
  if (!len) return false;
  let n = 0;
  for (const t of s.trunk) for (const side of ['L', 'R']) if (t[side].length >= len) n++;
  return n >= (s.cfg.crownCount || 2);
}

function growTrunk(s, why = null) {
  if (s.trunk.length >= goalHeight(s)) return;
  const h = s.trunk.length;
  const pay = why !== 'rain' || s.cfg.force?.rain ? forcePrice(s, h) : 0;
  if (pay && (s.force || 0) < pay) return void log(s, 'noForce', { need: pay, have: s.force || 0, why: why || undefined });
  if (s.flood) return void log(s, 'flooded', { why: why || undefined });
  if (s.cfg.sap && h && why !== 'rain') { if (s.sap < s.cfg.sap.grow) return; s.sap -= s.cfg.sap.grow; }
  const c = draw(s, 'trunk');
  if (!c) return;
  const t = { id: 't' + ++s.seq, card: c, bark: null, hollow: null, L: [], R: [] };
  s.trunk.push(t);
  // 18.12.2026: орёл-сторож всегда на самой верхушке — ствол вырос, орёл пересел выше
  for (const e of B.entsOfType(s, 'eagle')) if (e.guard) e.at = t.id;
  if (pay) s.force -= pay;
  log(s, 'grow', { cell: t.id, row: s.trunk.length, why: why || undefined, force: pay || undefined });
}

// тихое начало (Q-37): пожар возвращается в колоду, тянется другая погода
function drawWeather(s) {
  let c = draw(s, 'weather');
  for (let k = 0; c && k < 20 && s.turn <= s.cfg.calmTurns && s.cards[c].type === 'wildfire'; k++) {
    const again = draw(s, 'weather');
    s.decks.weather.push(c);
    c = again;
  }
  return c;
}

// Q-37: условия, при которых ствол в этот ход не растёт.
// 8-й круг (решение владельца 09.12.2026): рост держат только бобр и короед (и голодный короед);
// гусеницы рост ствола не держат, зато не дают удлинить свою ветку.
// tree-v29 (решение владельца 22.12.2026): ещё трутовик и листоед.
const PESTS = new Set(['beaver', 'beetle', 'fungus', 'leafBeetle']);
function growthBlocked(s) {
  const g = s.cfg.growthBlock;
  if (!g.length || !s.trunk.length || s.trunk.length < s.cfg.blockMinTrunk) return null;
  const bp = s.cfg.blockPests ? new Set(s.cfg.blockPests) : PESTS;
  // честный порядок: вредитель держит рост, только если у игрока уже был ход на ответ
  const lim = s.cfg.fair ? s.turn - 1 : Infinity;
  if (g.includes('pest') && Object.values(s.ents).some((e) => bp.has(e.type) && (e.born ?? -1) < lim)) return 'pest';
  if (g.includes('fire') && s.fx.wildfire) return 'fire';
  // полёвка подгрызает корень: пока она у корня (со следующего хода после прихода), ствол не растёт
  if (B.entsOfType(s, 'vole').some((v) => v.born < (s.cfg.fair ? s.turn - 1 : s.turn))) return 'vole';
  if (g.includes('winter') && seasonOf(s.turn) === 'winter') return 'winter';
  return null;
}

// Кто из вредителей сейчас на дереве и где — для строки журнала «ствол не вырос».
function pestList(s) {
  if (s.noLog) return undefined;
  return B.ents(s)
    .filter((e) => PESTS.has(e.type) && (!s.cfg.fair || (e.born ?? -1) < s.turn - 1))
    .sort((a, b) => a.seq - b.seq)
    .map((e) => ({ what: e.type, hungry: !!e.hungry, bush: e.type === 'beaver' && !!B.bush(s), pos: where(s, e.at) }));
}

// Кого можно прогнать каплями силы прямо сейчас: обычного вредителя — за 1, супер-дебаф — за 2.
const DRIVE = new Set(['snake', 'cuckoo', 'beaver', 'beetle', 'caterpillarGreen', 'caterpillarBlack', 'bear', 'moose', 'vole', 'crow', 'leafBeetle', 'fungus']);
export const canDrive = (type) => DRIVE.has(type);
export function driveList(s) {
  const D = s.cfg.drive;
  if (!D || s.phase !== 'player') return [];
  const f = s.force || 0;
  const out = [];
  if (f >= D.cost) for (const e of B.ents(s)) if (DRIVE.has(e.type)) out.push({ id: e.id, type: e.type, cost: D.cost });
  if (s.boss && f >= D.boss) out.push({ id: 'boss', type: s.boss.type, cost: D.boss });
  return out;
}

// копия партии: список карт и настройки не меняются, их не копируем
function deep(x) {
  if (x === null || typeof x !== 'object') return x;
  if (Array.isArray(x)) return x.map(deep);
  const o = {};
  for (const k in x) o[k] = deep(x[k]);
  return o;
}
function cloneState(s) {
  const o = {};
  for (const k in s) o[k] = k === 'cards' || k === 'cfg' ? s[k] : deep(s[k]);
  return o;
}

export function applyAction(state, action) {
  const s = cloneState(state);
  if (s.phase === 'over') throw new Error('game over');
  s.ph = 'player';
  switch (action.type) {
    case 'play': {
      if (s.phase !== 'player') throw new Error('not player phase');
      if (!legalTargets(s, action.card).some((t) => sameTarget(t, action.target))) {
        throw new Error('illegal target');
      }
      playCard(s, action.card, action.target);
      revealFc(s);
      break;
    }
    case 'drive': {
      const l = driveList(s).find((x) => x.id === action.id);
      if (!l) throw new Error('illegal drive');
      s.force -= l.cost;
      if (l.id === 'boss') { log(s, 'driven', { what: l.type, n: l.cost }); s.flood = false; s.boss = null; }
      else { log(s, 'driven', { what: l.type, n: l.cost, cell: s.ents[l.id].at }); removeEnt(s, l.id, 'discard', 'driven'); }
      break;
    }
    case 'discard': {
      if (s.phase !== 'player') throw new Error('not player phase');
      const i = s.hand.indexOf(action.card);
      if (i < 0) throw new Error('no such card');
      s.hand.splice(i, 1);
      cardTo(s, action.card, 'discard');
      // свет: сброшенная карта возвращает свою цену (17.12, tree-v23)
      const back = s.cfg.sap ? Math.min(cardPrice(s, s.cards[action.card].type), s.cfg.sap.cap - s.sap) : 0;
      if (back > 0) s.sap += back;
      log(s, 'discard', { what: s.cards[action.card].type, card: action.card, ...(back > 0 ? { light: back } : {}) });
      break;
    }
    case 'end': {
      if (s.phase !== 'player') throw new Error('not player phase');
      if (s.hand.length > (s.cfg.handMax || HAND_MAX)) throw new Error('hand over limit');
      endPlayerPhase(s);
      break;
    }
    case 'choose': {
      if (s.phase !== 'choice' || !s.pending) throw new Error('no choice pending');
      if (!s.pending.options.includes(action.target)) throw new Error('illegal choice');
      resolveChoice(s, action.target);
      break;
    }
    default:
      throw new Error('unknown action ' + action.type);
  }
  cp(s);
  return s;
}

export function sameTarget(a, b) {
  if (!a || !b) return false;
  for (const k of ['cell', 'side', 'slot', 'obj']) if ((a[k] ?? null) !== (b[k] ?? null)) return false;
  return true;
}

function endPlayerPhase(s) {
  creaturePhase(s); // 4
  if (s.phase === 'over') return;
  const calm = s.turn <= s.cfg.calmTurns; // тихое начало — без дебафов и пожара (Q-37)
  if (!calm) for (let n = s.cfg.debuffs[SEASONS.indexOf(seasonOf(s.turn))]; n > 0; n--) debuffPhase(s); // 5
  weatherPhase(s); // 6
  cp(s);
  if (s.pending) {
    s.phase = 'choice';
    return;
  }
  finishTurn(s);
}

function resolveChoice(s, target) {
  const p = s.pending;
  s.pending = null;
  s.ph = 'weather';
  if (p.type === 'removeBranchCell') {
    const loc = B.locate(s, target);
    log(s, 'sunPrune', { cell: target });
    removeBranchFrom(s, loc.i, loc.side, loc.k, 'deck', 'sun');
  }
  s.phase = 'resolving';
  finishTurn(s);
}

function finishTurn(s) {
  cp(s); // конец погоды
  s.ph = 'end';
  endOfTurn(s);
  cp(s);
  // Решение владельца 03.12.2026 (заменяет Q-34): ствол потерял все клетки — поражение.
  if (!s.trunk.length) return finish(s, 'lose', 'noTrunk');
  // дождь весной и летом мог дорастить ствол до 10 — победа сразу
  if (s.trunk.length >= goalHeight(s)) return finish(s, 'win', 'grown');
  if (s.turn >= TURNS) return finish(s, 'lose', 'time');
  s.turn++;
  startTurn(s);
}

// ---------------------------------------------------------------- фаза игрока

const ROOT_CARDS = new Set(['bush', 'grass', 'worm', 'anthill', 'hedgehog']);
export function legalTargets(s, cardId) {
  if (s.phase !== 'player' || !s.hand.includes(cardId)) return [];
  const type = s.cards[cardId].type;
  if (s.cfg.sap && s.sap < cardPrice(s, type)) return [];
  if (s.flood && ROOT_CARDS.has(type)) return []; // у корня вода
  const out = [];
  const smoke = s.fx.smoke; // Q-35: в дым живые не садятся, карты остаются на руке
  const cells = B.allBranchCells(s);
  switch (type) {
    case 'branch': {
      const nb = B.branchCount(s);
      for (const t of s.trunk) {
        for (const side of ['L', 'R']) {
          const n = t[side].length;
          if (n > 0 && caterpillarOn(s, t[side])) continue; // гусеница не даёт удлинить свою ветку (09.12.2026)
          if ((n === 0 && nb < MAX_BRANCHES) || (n > 0 && n < BRANCH_LEN)) out.push({ cell: t.id, side });
        }
      }
      break;
    }
    case 'leaf':
      for (const b of cells) for (const slot of ['leafTop', 'leafBottom']) if (!b[slot]) out.push({ cell: b.id, slot });
      break;
    case 'bird':
      if (smoke || B.eagleGuard(s)) break;
      for (const b of cells) {
        const obj = B.cellObject(s, b.id);
        if (!obj && !B.cellCreature(s, b.id)) out.push({ cell: b.id });
        else if (obj && obj.type === 'nest' && !B.contents(s, obj.id).length) out.push({ cell: b.id }); // только в пустое гнездо
      }
      break;
    case 'nest':
      for (const b of cells) {
        const cr = B.cellCreature(s, b.id);
        if (!B.cellObject(s, b.id) && (!cr || cr.type === 'bird')) out.push({ cell: b.id });
      }
      break;
    case 'flower': {
      // Решение владельца 03.12.2026 (вместо Q-17): цветок — только на клетку ветки, не на куст.
      for (const b of cells) if (B.isEmptyBranchCell(s, b.id)) out.push({ cell: b.id });
      break;
    }
    case 'bee':
      if (smoke) break;
      // tree-v29 (решение владельца 22.12.2026): пчела — на цветок (опылит — будет яблоко) или в свободное дупло (сделает улей)
      for (const f of B.entsOfType(s, 'flower')) if (!B.contents(s, f.id).length) out.push({ cell: f.at, obj: f.id });
      for (const t of s.trunk) if (t.hollow && !hollowBusy(s, t.id)) out.push({ cell: t.id });
      { const bu = s.cfg.beeBush && B.bush(s); // tree-v32: пчела на куст — ход отпугивает бобра и лося
        if (bu && !bu.hive && B.entsOfType(s, 'bee').filter((x) => x.in === bu.id).length < (s.cfg.bushHive ? 2 : 1)) out.push({ cell: 'bush', obj: bu.id }); }
      break;
    case 'bark':
      for (const t of s.trunk) if (!t.bark) out.push({ cell: t.id }); // Q-15: максимум 1
      break;
    case 'bush':
      if (!B.bush(s)) out.push({ cell: 'root' }); // Q-18: куст один
      break;
    case 'grass':
      // Решение владельца 07.12.2026: трава — только на пустой корень (нет ни куста, ни травы).
      if (!B.bush(s) && !B.entsOfType(s, 'grass').length) out.push({ cell: 'root' });
      break;
    case 'woodpecker': // tree-v29: пока на дереве орёл, дятел не прилетает
      if (!smoke && s.trunk.length && !B.entsOfType(s, 'eagle').length) out.push({ cell: s.trunk[s.trunk.length - 1].id });
      break;
    case 'squirrel': // Q-21: прямо в дупло
      if (smoke) break;
      for (const t of s.trunk) {
        if (t.hollow && !hollowBusy(s, t.id)) out.push({ cell: t.id });
      }
      // tree-v32 (решение владельца 22.12.2026): свободного дупла нет — белка съедает трутовик
      if (!out.length && s.cfg.squirrelFungus !== false) for (const f of B.entsOfType(s, 'fungus')) out.push({ cell: f.at, obj: f.id });
      break;
    case 'hedgehog': // ёж — у корня, один на дереве
      if (!smoke && s.trunk.length && !B.entsOfType(s, 'hedgehog').length) out.push({ cell: 'root' });
      break;
    case 'anthill': // муравейник — у корня, один
      if (s.trunk.length && !B.entsOfType(s, 'anthill').length) out.push({ cell: 'root' });
      break;
    case 'worm': // 13-й круг: клубок дождевых червей у корня, один
      if (s.trunk.length && !B.entsOfType(s, 'worm').length) out.push({ cell: 'root' });
      break;
    case 'owl': // 13-й круг: сова — только в свободное дупло, одна
      if (smoke || B.entsOfType(s, 'owl').length) break;
      for (const t of s.trunk) if (t.hollow && !hollowBusy(s, t.id)) out.push({ cell: t.id });
      break;
    default:
      break;
  }
  // Горящая нижняя клетка ствола недоступна: ни коры, ни ветки из неё, ни белки в её дупло (7-й круг, 08.12.2026).
  if (s.fx.wildfire && s.trunk[0] && FIRE_LOCK.has(type)) return out.filter((x) => x.cell !== s.trunk[0].id);
  return out;
}
const FIRE_LOCK = new Set(['bark', 'branch', 'squirrel', 'owl', 'bee']);
// дупло занято: белка, кукушка, сова, пчела или улей (в улей нельзя садиться никому — tree-v29)
function hollowBusy(s, cellId) {
  return B.entsAt(s, cellId).some((e) => e.type === 'squirrel' || e.type === 'owl' || e.type === 'hive' || (e.slot === 'hollow' && (e.type === 'cuckoo' || e.type === 'bee')));
}
function caterpillarOn(s, cells) {
  return cells.some((b) => B.entsAt(s, b.id).some((e) => CATERPILLARS.has(e.type)));
}

// Почему у карты сейчас нет места (для подсказки игроку). null — место есть.
export function noTargetReason(s, cardId) {
  if (legalTargets(s, cardId).length) return null;
  if (s.phase !== 'player') return 'phase';
  const type = s.cards[cardId].type;
  if (s.cfg.sap && s.sap < cardPrice(s, type)) return 'light'; // не хватает света
  if (s.flood && ROOT_CARDS.has(type)) return 'flood';
  const cells = B.allBranchCells(s);
  const smokeBlocks = ['bird', 'bee', 'woodpecker', 'squirrel', 'hedgehog', 'owl'];
  if (s.fx.smoke && smokeBlocks.includes(type)) return 'smoke';
  if (s.fx.wildfire && FIRE_LOCK.has(type) && s.trunk.length && legalTargets({ ...s, fx: { ...s.fx, wildfire: false } }, cardId).length) return 'fire';
  switch (type) {
    case 'branch': return s.trunk.some((x) => ['L', 'R'].some((sd) => x[sd].length && x[sd].length < BRANCH_LEN && caterpillarOn(s, x[sd]))) ? 'caterpillar' : 'branchesFull';
    case 'leaf': return cells.length ? 'leavesFull' : 'noBranch';
    case 'bird': return B.eagleGuard(s) ? 'eagle' : cells.length ? 'branchesBusy' : 'noBranch';
    case 'nest':
    case 'flower': return cells.length ? 'branchesBusy' : 'noBranch';
    case 'bee': return B.entsOfType(s, 'flower').length || s.trunk.some((t) => t.hollow) ? 'flowersBusy' : 'noFlower';
    case 'woodpecker': return B.entsOfType(s, 'eagle').length ? 'eagleWoodpecker' : 'none';
    case 'bark': return 'barkFull';
    case 'bush': return 'bushExists';
    case 'grass': return B.bush(s) ? 'bushExists' : 'grassExists';
    case 'squirrel': return s.trunk.some((t) => t.hollow) ? 'hollowsBusy' : 'noHollow';
    case 'hedgehog': return s.trunk.length ? 'hedgehogExists' : 'noTrunk';
    case 'anthill': return s.trunk.length ? 'anthillExists' : 'noTrunk';
    case 'owl': return B.entsOfType(s, 'owl').length ? 'owlExists' : s.trunk.some((t) => t.hollow) ? 'hollowsBusy' : 'noHollow';
    case 'worm': return s.trunk.length ? 'wormExists' : 'noTrunk';
    default: return 'none';
  }
}

export function cardPrice(s, type) {
  return s.cfg.sap ? (s.cfg.sap.price[type] ?? 0) : 0;
}
function playCard(s, cardId, target) {
  const type = s.cards[cardId].type;
  if (s.cfg.sap) s.sap -= cardPrice(s, type);
  s.hand.splice(s.hand.indexOf(cardId), 1);
  bump(s.stats.played, type);
  log(s, 'play', { what: type, card: cardId, cell: target.cell, side: target.side, slot: target.slot, obj: target.obj });
  switch (type) {
    case 'branch': {
      const t = B.trunkCell(s, target.cell);
      const b = { id: 'b' + ++s.seq, card: cardId, leafTop: null, leafBottom: null };
      t[target.side].push(b);
      log(s, 'branchPlaced', { cell: b.id });
      break;
    }
    case 'leaf':
      B.branchCell(s, target.cell)[target.slot] = cardId;
      break;
    case 'bird': {
      const obj = B.cellObject(s, target.cell);
      const bird = addEnt(s, 'bird', target.cell, { card: cardId, in: obj ? obj.id : null });
      // Есть гусеница или короед — птица сразу ест и вьёт гнездо (раздел 6; короеды — решение 08.12.2026).
      // 11-й круг: сначала кадр «птица села», потом бросок к добыче — чтобы было видно, кто кого съел.
      if (birdPrey(s).length) {
        cp(s);
        birdHunt(s, bird);
      }
      break;
    }
    case 'nest': {
      const nest = addEnt(s, 'nest', target.cell, { card: cardId });
      const bird = B.cellCreature(s, target.cell);
      if (bird && bird.type === 'bird') bird.in = nest.id;
      break;
    }
    case 'flower':
      addEnt(s, 'flower', target.cell, { card: cardId, slot: target.slot ?? null });
      break;
    case 'bee':
      if (target.cell === 'bush') {
        const bee = addEnt(s, 'bee', 'bush', { card: cardId, in: target.obj, guard: true });
        cp(s);
        for (const x of B.entsOfType(s, 'beaver', 'moose')) { removeEnt(s, x.id, 'deck', 'beeBush'); log(s, 'beeScaresBush', { what: x.type, by: bee.id }); }
        // две пчелы на кусте — в кусте улей
        const two = B.entsOfType(s, 'bee').filter((x) => x.guard);
        if (s.cfg.bushHive && two.length >= 2) {
          for (const x of two) removeEnt(s, x.id, 'deck', 'hive');
          s.ents[target.obj].hive = true;
          log(s, 'hiveAppears', { cell: 'bush', bush: true });
          cp(s);
          if (s.boss?.type === 'beavers') bossGone(s, 'bossScared', { why: 'hive' });
        }
      } else if (target.obj) addEnt(s, 'bee', target.cell, { card: cardId, in: target.obj });
      else addEnt(s, 'bee', target.cell, { card: cardId, slot: 'hollow' }); // в дупло — на следующий ход улей
      break;
    case 'bark':
      B.trunkCell(s, target.cell).bark = cardId;
      break;
    case 'bush':
      // Куст на место травы: трава больше не нужна и уходит в колоду (07.12.2026).
      for (const g of B.entsOfType(s, 'grass')) removeEnt(s, g.id, 'deck', 'bushPlanted');
      addEnt(s, 'bush', 'root', { card: cardId, eaten: 0 });
      break;
    case 'grass':
      addEnt(s, 'grass', 'root', { card: cardId });
      break;
    case 'woodpecker': {
      // Решение владельца 21.12.2026 (tree-v27): дятел на дереве не сидит. Есть короед или трутовик —
      // съедает ближайшего и улетает; нет — делает дупло (в верхней клетке ствола без дупла) и улетает.
      // tree-v29 (22.12.2026): на верхушку не садится — сразу прилетает к делу.
      const prey = B.nearest(s, target.cell, B.entsOfType(s, 'beetle', 'fungus'), (b) => b.at);
      const hol = prey ? null : [...s.trunk].reverse().find((x) => !x.hollow);
      const wp = addEnt(s, 'woodpecker', prey ? prey.at : (hol || s.trunk[s.trunk.length - 1]).id, { card: cardId, madeHollow: false });
      cp(s);
      if (prey) {
        removeEnt(s, prey.id, 'deck', 'woodpecker');
        log(s, 'woodpeckerEats', { what: prey.type, cell: wp.at, by: wp.id });
      } else if (hol) {
        hol.hollow = { nuts: 0 };
        wp.madeHollow = true;
        log(s, 'hollowMade', { cell: hol.id, by: wp.id });
      }
      cp(s);
      removeEnt(s, wp.id, 'deck', 'done');
      log(s, 'woodpeckerLeaves');
      break;
    }
    case 'squirrel':
      if (target.obj && s.ents[target.obj]?.type === 'fungus') {
        const sq = addEnt(s, 'squirrel', target.cell, { card: cardId, slot: 'fungus' });
        cp(s);
        removeEnt(s, target.obj, 'deck', 'squirrel');
        log(s, 'squirrelEatsFungus', { cell: target.cell, by: sq.id });
        cp(s);
        removeEnt(s, sq.id, 'deck', 'done');
        log(s, 'squirrelLeaves');
        break;
      }
      addEnt(s, 'squirrel', target.cell, { card: cardId, slot: 'hollow' });
      break;
    case 'hedgehog': {
      // Ёж при появлении (7-й круг, 08.12.2026): змею на ветках нижней клетки ствола съедает,
      // змею в ряду «У ствола» (у корня, у куста, на самой нижней клетке) прогоняет.
      const hog = addEnt(s, 'hedgehog', 'root', { card: cardId });
      cp(s); // сначала ёж пришёл, потом ест (11-й круг)
      let did = false;
      for (const v of B.entsOfType(s, 'vole')) {
        removeEnt(s, v.id, 'deck', 'hedgehog');
        log(s, 'hedgehogEats', { what: 'vole', cell: 'root', by: hog.id, who: v.id });
        did = true;
      }
      for (const sn of B.entsOfType(s, 'snake').sort((a, b) => a.seq - b.seq)) {
        const l = B.locate(s, sn.at);
        const cell = sn.at;
        if (sn.at === 'root' || sn.at === 'bush' || (l && l.kind === 'trunk' && l.i === 0)) {
          log(s, 'hedgehogChases', { what: 'snake', cell, by: hog.id, who: sn.id });
          removeEnt(s, sn.id, 'deck', 'hedgehogChase');
          did = true;
        } else if (l && l.kind === 'branch' && l.i === 0) {
          log(s, 'hedgehogEats', { what: 'snake', cell, by: hog.id, who: sn.id });
          removeEnt(s, sn.id, 'deck', 'hedgehog');
          did = true;
        }
      }
      // 14-й круг (решение владельца 16.12.2026): сделал дело — ушёл
      if (did) {
        cp(s);
        removeEnt(s, hog.id, 'deck', 'leaves');
        log(s, 'hedgehogLeaves');
      }
      break;
    }
    case 'anthill': {
      // Муравейник (7-й круг, 09.12.2026) живёт 2 хода. 11-й круг (решение владельца 14.12.2026): прогоняет одно существо
      // и пропадает. При выкладке гонит того из бобров, волков и лосей на дереве, кто пришёл раньше всех (медведя не трогает).
      const ant = addEnt(s, 'anthill', 'root', { card: cardId });
      const x = B.ents(s).sort((a, b) => a.seq - b.seq).find((y) => ANTHILL_CHASES.has(y.type) && y.type !== 'bear' && !y.cocoon);
      if (x) {
        cp(s); // сначала муравейник появился, потом прогнал
        removeEnt(s, x.id, 'deck', 'anthill');
        removeEnt(s, ant.id, 'deck', 'used');
        log(s, 'anthillGone', { why: 'used' });
      }
      break;
    }
    case 'worm':
      addEnt(s, 'worm', 'root', { card: cardId });
      break;
    case 'owl': {
      const owl = addEnt(s, 'owl', target.cell, { card: cardId, slot: 'hollow' });
      cp(s); // сначала сова села, потом охотится
      owlHunt(s, owl);
      break;
    }
    default:
      break;
  }
}

// Сова (13-й круг, решение владельца 16.12.2026): сидит в дупле 3 хода; при выкладке и каждый ход ловит
// ближайшего к корню короеда, гусеницу или полёвку; пока она на дереве, ворона и полёвка не приходят.
function owlHunt(s, e) {
  const prey = B.entsOfType(s, ...(s.cfg.owlPrey || ['vole', 'beetle', ...CATERPILLARS]));
  const p = B.lowest(s, prey, (x) => x.at);
  if (p) { const cell = p.at; removeEnt(s, p.id, 'deck', 'owl'); log(s, 'owlEats', { what: p.type, cell, by: e.id }); }
}

// ---------------------------------------------------------------- фаза существ

// Супер-дебафы (26.12.2026): приходят один раз за партию, действуют до пяти ходов, стоят рядом с деревом.
const POND_STOPS = new Set(['beaver', 'bear', 'snake', 'moose', 'vole', 'boar', 'fox', 'wolf']);
export const BOSS_ACTS = 5;
export const DAM_LOGS = 3;
function bossGone(s, ev, data = {}) {
  log(s, ev, { what: s.boss.type, ...data });
  s.boss = null;
}
function bossPhase(s) {
  if (!s.cfg.bosses) return;
  s.ph = 'boss';
  for (const k of s.cfg.bosses) {
    if (!s.bossPlan[k] || s.bossPlan[k] > s.turn || s.boss) continue;
    s.bossPlan[k] = 0;
    s.boss = { type: k, acts: 0, dam: 0, n: 1, fed: 0 };
    log(s, 'bossCome', { what: k });
    cp(s);
    return;
  }
  if (!s.boss || !s.trunk.length) return;
  s.boss.acts++;
  BOSS[s.boss.type](s, s.boss);
  cp(s);
}
const BOSS = {
  // Семья бобров: три бревна — плотина; пруд смывает всё у корня, ствол не растёт, пока вода не сойдёт.
  beavers(s, b) {
    if (b.dam >= DAM_LOGS) {
      if (--b.pond > 0) return void log(s, 'pond', { n: b.pond });
      s.flood = false;
      return bossGone(s, 'bossDone');
    }
    const bu = B.bush(s);
    if (bu?.hive) return bossGone(s, 'bossScared', { why: 'hive' });
    if (bu) { log(s, 'bossDistracted', { what: 'beavers' }); return removeEnt(s, bu.id, 'discard', 'beavers'); }
    const i = s.trunk.findIndex((x) => x.L.length || x.R.length);
    const bark = s.trunk.findIndex((x) => x.bark);
    const n = b.dam + 1;
    if (i >= 0) {
      const t = s.trunk[i];
      const d = t.L.length >= t.R.length ? 'L' : 'R';
      const k = t[d].length - 1;
      log(s, 'bossWood', { obj: 'branch', cell: t[d][k].id, n });
      removeBranchFrom(s, i, d, k, 'deck', 'beavers');
    } else if (bark >= 0) {
      const t = s.trunk[bark];
      log(s, 'bossWood', { obj: 'bark', cell: t.id, n });
      cardTo(s, t.bark, 'discard');
      t.bark = null;
    } else {
      log(s, 'bossWood', { obj: 'trunk', cell: s.trunk[0].id, n });
      loseTrunkCell(s, 0, 'beavers');
    }
    if (++b.dam < DAM_LOGS) return undefined;
    cp(s);
    b.pond = 4;
    s.flood = true;
    log(s, 'damBuilt');
    for (const x of B.ents(s)) if (s.ents[x.id] && x.at === 'root') removeEnt(s, x.id, 'deck', 'flood');
    s.fx.wildfire = false;
    return undefined;
  },
  // Стая ворон: каждый ход на одну больше (до четырёх), каждая уносит что-то одно.
  crows(s, b) {
    if (B.entsOfType(s, 'owl').length) return bossGone(s, 'bossScared', { why: 'owl' });
    let got = 0;
    for (let k = 0; k < b.n; k++) {
      const nest = emptyNests(s)[0];
      const food = B.entsOfType(s, 'apple', 'applesFallen', 'nutsFallen')[0];
      if (s.groundEggs > 0) { log(s, 'crowsTake', { obj: 'egg', cell: 'root' }); s.groundEggs--; }
      else if (food) { log(s, 'crowsTake', { obj: food.type, cell: food.at }); removeEnt(s, food.id, 'deck', 'crows'); }
      else if (nest) { log(s, 'crowsTake', { obj: 'nest', cell: nest.at }); removeEnt(s, nest.id, 'deck', 'crows'); }
      else {
        const c = B.allBranchCells(s).find((x) => x.leafTop || x.leafBottom);
        if (!c) break;
        const slot = c.leafTop ? 'leafTop' : 'leafBottom';
        log(s, 'crowsTake', { obj: 'leaf', cell: c.id });
        cardTo(s, c[slot], 'deck');
        c[slot] = null;
      }
      got++;
    }
    if (!got) return bossGone(s, 'bossHungry');
    b.n = Math.min(4, b.n + 1);
    return b.acts >= BOSS_ACTS ? (cp(s), bossGone(s, 'bossDone')) : undefined;
  },
  // Медведь-хозяин: сыт с двух угощений; нечего есть — разоряет корень, сдирает кору, ломает ветки.
  bear(s, b) {
    const one = (...types) => B.entsOfType(s, ...types)[0];
    const apples = one('applesFallen', 'apple');
    const nuts = one('nutsFallen');
    const food = apples ? 'apple' : s.groundEggs > 0 ? 'egg' : nuts ? 'nuts' : null;
    if (food) {
      log(s, 'bossFed', { what: 'bear', obj: food, cell: apples ? apples.at : 'root', n: b.fed + 1 });
      if (apples) removeEnt(s, apples.id, 'deck', 'bear');
      else if (food === 'egg') s.groundEggs--;
      else removeEnt(s, nuts.id, 'none', 'bear');
      if (++b.fed >= 2) { cp(s); return bossGone(s, 'bossFull'); }
    } else {
      const bu = B.bush(s);
      const hive = one('hive');
      const dig = one('worm', 'anthill', 'hedgehog', 'bush', 'grass');
      if (bu?.hive) {
        log(s, 'bossHive', { cell: 'bush' });
        removeEnt(s, bu.id, 'discard', 'bear');
        cp(s);
        return bossGone(s, 'bossScared', { why: 'bees' });
      }
      if (hive) {
        const i = s.trunk.findIndex((x) => x.id === hive.at);
        log(s, 'bossHive', { cell: hive.at });
        removeEnt(s, hive.id, 'discard', 'bear');
        if (i >= 0) loseTrunkCell(s, i, 'bear');
        cp(s);
        return bossGone(s, 'bossScared', { why: 'bees' });
      }
      const barks = s.trunk.filter((x) => x.bark).slice(0, 2);
      if (dig) { log(s, 'bossDig', { obj: dig.type, cell: 'root' }); removeEnt(s, dig.id, 'discard', 'bear'); }
      else if (barks.length) for (const x of barks) { log(s, 'bossBark', { cell: x.id }); cardTo(s, x.bark, 'discard'); x.bark = null; }
      else {
        let q = null;
        s.trunk.forEach((x, i) => { for (const d of ['L', 'R']) if (x[d].length && (!q || x[d].length > q.n)) q = { i, d, n: x[d].length }; });
        log(s, 'bossBreak', { obj: q ? 'branch' : 'trunk', cell: q ? s.trunk[q.i][q.d][q.n - 1].id : s.trunk[0].id });
        if (q) removeBranchFrom(s, q.i, q.d, q.n - 1, 'discard', 'bear');
        else loseTrunkCell(s, 0, 'bear');
      }
    }
    return b.acts >= BOSS_ACTS ? (cp(s), bossGone(s, 'bossDone')) : undefined;
  },
};

function creaturePhase(s) {
  bossPhase(s);
  s.ph = 'creatures';
  // Q-36: снег (−1) и зимнее солнце (+1) складываются и гасят друг друга.
  const moves = Math.max(0, 1 + s.moveBonus);
  if (s.moveBonus) log(s, moves === 0 ? 'frozen' : 'extraMoves', { moves });
  s.moveBonus = 0;
  if (s.fx.wildfire) burn(s); // TODO(spec): весенний пожар горит в начале фазы существ
  cp(s);
  // Q-3: существа действуют в порядке появления на дереве. Объекты тикают в том же порядке.
  const order = B.ents(s).sort((a, b) => a.seq - b.seq).map((e) => e.id);
  for (const id of order) {
    const e = s.ents[id];
    if (!e) continue;
    const pg = s.cfg.pestGrow && PEST_DECK.has(e.type) && e.card ? Math.max(0, Math.min(s.cfg.pestGrow.cap, s.turn - e.born - s.cfg.pestGrow.from + 1)) : 0;
    if (pg) bump(s.stats.events, 'pestStrong');
    if (LIVING.has(e.type)) {
      for (let m = 0; m < moves + pg && s.ents[id]; m++) {
        act(s, s.ents[id]);
        cp(s);
      }
    } else {
      for (let m = 0; m < 1 + pg && s.ents[id]; m++) { tick(s, s.ents[id]); cp(s); }
    }
  }
}
const PEST_DECK = new Set(Object.keys(DECKS.debuff));

function burn(s) {
  if (!s.trunk.length) {
    // Ствол сгорел целиком: пожар гаснет, в конце хода — поражение (решение 03.12, вместо Q-34).
    s.fx.wildfire = false;
    log(s, 'fireOut', { cause: 'noTrunk' });
    return;
  }
  if (s.cfg.fireTurns && (s.fx.fireBurns || 0) >= s.cfg.fireTurns) {
    s.fx.wildfire = false;
    s.fx.fireBurns = 0;
    log(s, 'fireOut', { cause: 'burnedOut' });
    return;
  }
  s.fx.fireBurns = (s.fx.fireBurns || 0) + 1;
  log(s, 'burn', { cell: s.trunk[0].id });
  // 12-й круг, решение владельца 15.12.2026: в первый ход огонь уничтожает всё в клетке
  // (кору, существ, орехи в дупле, ветки этой клетки), со второго — саму клетку ствола
  if (s.fx.fireBurns === 1) {
    const t = s.trunk[0];
    if (t.bark) { cardTo(s, t.bark, 'discard'); t.bark = null; log(s, 'barkBurnt', { cell: t.id }); }
    for (const e of B.entsAt(s, t.id)) removeEnt(s, e.id, 'discard', 'fire');
    if (t.hollow) t.hollow.nuts = 0;
    removeBranchFrom(s, 0, 'L', 0, 'discard', 'fire');
    removeBranchFrom(s, 0, 'R', 0, 'discard', 'fire');
    return;
  }
  loseTrunkCell(s, 0, 'fire');
}

function tick(s, e) {
  const next = e.born < s.turn; // «на следующий ход»
  switch (e.type) {
    case 'nest': {
      // 10-й круг (решение владельца 10.12.2026): из гнезда больше не вылупляется птица.
      // Птица, сидящая в гнезде, каждый ход несёт яйцо — оно падает к корню.
      const occ = B.occupantOf(s, e.id);
      if (s.cfg.eggFall && next && occ && occ.type === 'bird') {
        s.groundEggs = (s.groundEggs || 0) + 1;
        log(s, 'eggFalls', { cell: e.at, by: occ.id });
        break;
      }
      break;
    }
    case 'crowEgg':
    case 'eagleEgg':
      if (next) {
        const nest = e.in;
        const kind = e.type === 'crowEgg' ? 'crowChick' : 'eagleChick';
        const at = e.at;
        removeEnt(s, e.id, 'deck', 'hatch');
        addEnt(s, kind, at, { in: nest });
        log(s, 'chickOut', { what: kind, cell: at });
        if (kind === 'crowChick') darken(s, 2, 'crowChick', at); // tree-v29: воронёнок из яйца — −2 света
      }
      break;
    case 'egg':
      if (next) hatchEgg(s, e);
      break;
    case 'redEgg':
      if (next) {
        const nest = e.in;
        removeEnt(s, e.id, 'deck', 'hatch');
        addEnt(s, 'chick', e.at, { in: nest, acts: 0 });
        log(s, 'chickHatched', { cell: e.at });
      }
      break;
    case 'grass':
      // Q-18: если куст уже есть — трава ждёт.
      if (next && !B.bush(s)) {
        removeEnt(s, e.id, 'deck', 'grow');
        addEnt(s, 'bush', 'root', { eaten: 0 });
        log(s, 'bushGrown', { cause: 'grass' });
      }
      break;
    case 'nutsFallen':
      if (s.cfg.nutEach) {
        // орехи лежат у корня; нет куста — из одного ореха вырастает куст
        if (!B.bush(s) && (e.n || 0) > 0) {
          e.n--;
          addEnt(s, 'bush', 'root', { eaten: 0 });
          log(s, 'bushGrown', { cause: 'nuts' });
        }
        if (!(e.n > 0)) removeEnt(s, e.id, 'deck', 'grow');
        break;
      }
      if (next) {
        removeEnt(s, e.id, 'deck', 'grow');
        if (!B.bush(s)) {
          addEnt(s, 'bush', 'root', { eaten: 0 });
          log(s, 'bushGrown', { cause: 'nuts' });
        }
      }
      break;
    case 'apple':
      // tree-v29 (решение владельца 22.12.2026): на следующий ход яблоко падает к корню, в кучку
      if (next) {
        const at = e.at;
        removeEnt(s, e.id, 'deck', 'falls');
        const pile = B.entsOfType(s, 'applesFallen')[0];
        if (pile) pile.t.push(s.turn);
        else addEnt(s, 'applesFallen', 'root', { t: [s.turn] });
        log(s, 'appleFalls', { cell: at });
      }
      break;
    case 'applesFallen': {
      // упавшие яблоки гниют через 2 хода
      const n0 = e.t.length;
      e.t = e.t.filter((x) => s.turn - x < 2);
      if (e.t.length < n0) log(s, 'applesRot', { n: n0 - e.t.length, cell: 'root' });
      if (!e.t.length) removeEnt(s, e.id, 'deck', 'rot');
      break;
    }
    case 'fungus': {
      // Трутовик (8-й круг, 09.12.2026): растёт на клетке ствола без коры; кору на эту клетку — гибнет;
      // на следующий ход после прихода клетка сгнивает (как удар по стволу).
      const i = s.trunk.findIndex((x) => x.id === e.at);
      if (i < 0) { removeEnt(s, e.id, 'deck', 'gone'); break; }
      if (s.trunk[i].bark) {
        removeEnt(s, e.id, 'deck', 'bark');
        log(s, 'fungusDies', { cell: e.at, cause: 'bark' });
        break;
      }
      if (next) {
        const cell = e.at;
        log(s, 'fungusRots', { cell, by: e.id });
        removeEnt(s, e.id, 'deck', 'rot');
        hitTrunk(s, i, 'fungus');
      }
      break;
    }
    case 'worm': // если рост был остановлен, черви ждут не больше 3 ходов
      if (s.turn - e.born >= 3) { removeEnt(s, e.id, 'deck', 'expired'); log(s, 'wormsGone'); }
      break;
    case 'anthill':
      // Муравейник живёт 2 хода: защищает в фазе дебафов хода, когда положен, и следующего.
      if (s.turn - e.born >= 2) {
        removeEnt(s, e.id, 'deck', 'expired');
        log(s, 'anthillGone');
      }
      break;
    default:
      break;
  }
}

function hatchEgg(s, egg) {
  const nest = egg.in;
  const at = egg.at;
  removeEnt(s, egg.id, 'deck', 'hatch');
  if (nest && s.ents[nest] && !B.occupantOf(s, nest)) {
    addEnt(s, 'bird', at, { in: nest });
  } else {
    // В гнезде уже сидит птица — птенец улетает на ближайшую пустую клетку ветки
    // и вьёт там своё гнездо (Q-8а). TODO(spec Q-8): если пустых клеток нет — птенец исчезает.
    const free = B.allBranchCells(s).filter((b) => B.isEmptyBranchCell(s, b.id)).map((b) => b.id);
    const cell = B.nearest(s, at, free);
    if (!cell) {
      log(s, 'birdLost', { cell: at });
      return;
    }
    addEnt(s, 'bird', cell, { in: null });
  }
  log(s, 'birdHatched', { cell: at });
}

function act(s, e) {
  if (e.idle) { // съел одно упавшее яйцо — ход стоит
    e.idle--;
    log(s, 'eggIdle', { what: e.type, cell: e.at, by: e.id });
    return undefined;
  }
  if (e.hungry) return hungryBite(s, e);
  switch (e.type) {
    case 'bird': return actBird(s, e);
    case 'woodpecker': return actWoodpecker(s, e);
    case 'bee': return actBee(s, e);
    case 'snake': return actSnake(s, e);
    case 'beaver': return actBeaver(s, e);
    case 'beetle': return actBeetle(s, e);
    case 'leafBeetle': return actLeafBeetle(s, e);
    case 'caterpillarGreen':
    case 'caterpillarBlack': return actCaterpillar(s, e);
    case 'bear': return actBear(s, e);
    case 'eagle': return actEagle(s, e);
    case 'cuckoo': return actCuckoo(s, e);
    case 'chick': return actChick(s, e);
    case 'moose': return actMoose(s, e);
    case 'hedgehog': return actHedgehog(s, e);
    case 'owl': owlHunt(s, e); if (s.turn - e.born >= (s.cfg.owlTurns || 3)) { cp(s); removeEnt(s, e.id, 'deck', 'leaves'); log(s, 'owlLeaves'); } return undefined;
    case 'vole': return actVole(s, e);
    case 'crow': return actCrow(s, e);
    case 'crowChick': return actYoung(s, e, crowArrive);
    case 'eagleChick': return actYoung(s, e, eagleArrive);
    default: return undefined; // белка работает в конце хода
  }
}

function makeNest(s, cellId, by) {
  // Гнездо берётся из колоды бафов, если там есть; иначе — жетон.
  const card = takeFromDeck(s, 'buff', 'nest', false);
  const nest = addEnt(s, 'nest', cellId, { card });
  log(s, 'nestBuilt', { cell: cellId, by }); // by — птица, которая вьёт (для анимации)
  return nest;
}

function canBirdSit(s, cellId) {
  if (!B.branchCell(s, cellId)) return false;
  const obj = B.cellObject(s, cellId);
  if (!obj) return !B.cellCreature(s, cellId);
  return obj.type === 'nest' && !B.contents(s, obj.id).length;
}

// Добыча птицы: гусеницы и короеды (короеды — решение владельца 08.12.2026).
function birdPrey(s) {
  return B.entsOfType(s, ...CATERPILLARS, 'beetle', 'leafBeetle'); // и листоед — tree-v29
}

function actBird(s, e) {
  if (birdPrey(s).length) return birdHunt(s, e);
  // На следующий ход на клетке птицы появляется гнездо, если слот объекта свободен (Q-7).
  if (!e.in && e.born < s.turn && B.branchCell(s, e.at) && !B.cellObject(s, e.at)) {
    e.in = makeNest(s, e.at, e.id).id;
  }
  return undefined;
}

function birdHunt(s, bird) {
  const prey = B.nearest(s, bird.at, birdPrey(s), (c) => c.at);
  if (!prey) return;
  const cell = prey.at;
  removeEnt(s, prey.id, 'deck', 'bird');
  log(s, 'birdEats', { what: prey.type, cell, by: bird.id });
  if (cell !== bird.at && canBirdSit(s, cell)) {
    const obj = B.cellObject(s, cell);
    bird.at = cell;
    bird.in = obj ? obj.id : null;
  }
  // …и сразу вьёт гнездо. TODO(spec Q-9): если на клетку гусеницы сесть нельзя, птица вьёт гнездо у себя.
  if (!bird.in && B.branchCell(s, bird.at) && !B.cellObject(s, bird.at)) bird.in = makeNest(s, bird.at, bird.id).id;
}

function actWoodpecker(s, e) {
  const beetles = B.entsOfType(s, 'beetle', 'fungus'); // и трутовик — 8-й круг
  const prey = B.nearest(s, e.at, beetles, (b) => b.at);
  if (!prey) return;
  e.at = prey.at;
  removeEnt(s, prey.id, 'deck', 'woodpecker');
  log(s, 'woodpeckerEats', { what: prey.type, cell: e.at, by: e.id });
}

function freeFlowers(s, exceptId) {
  return B.entsOfType(s, 'flower').filter((f) => f.id !== exceptId && !B.occupantOf(s, f.id));
}

// tree-v29 (решение владельца 22.12.2026): пчела на цветке на следующий ход опыляет его — на месте цветка яблоко;
// пчела в дупле на следующий ход делает там улей. Улей держится, пока его не разворошит медведь.
function actBee(s, e) {
  if (e.born >= s.turn) return;
  if (e.guard) { removeEnt(s, e.id, 'deck', 'done'); log(s, 'beeLeavesBush'); return; } // посидела на кусте ход — улетела
  if (e.slot === 'hollow') {
    const at = e.at;
    removeEnt(s, e.id, 'deck', 'hive');
    if (!B.trunkCell(s, at)) return;
    addEnt(s, 'hive', at, { slot: 'hollow' });
    log(s, 'hiveAppears', { cell: at, cause: 'bee' });
    return;
  }
  const f = s.ents[e.in];
  if (!f) return removeEnt(s, e.id, 'deck', 'gone');
  const at = f.at;
  log(s, 'pollinate', { cell: at, by: e.id });
  removeEnt(s, f.id, 'deck', 'apple');
  if (!B.branchCell(s, at)) return;
  addEnt(s, 'apple', at, {});
  log(s, 'appleGrows', { cell: at });
}

// Яблоки у корня (tree-v29): съесть одно — самое старое. true — было что съесть.
function applesOnGround(s) {
  const p = B.entsOfType(s, 'applesFallen')[0];
  return p ? p.t.length : 0;
}
function eatApple(s, who, by = null) {
  const p = B.entsOfType(s, 'applesFallen')[0];
  if (!p || !p.t.length) return false;
  p.t.shift();
  log(s, 'appleEaten', { what: who, cell: 'root', by: by || undefined });
  if (!p.t.length) removeEnt(s, p.id, 'deck', 'eaten');
  return true;
}
// Пришедший зверь находит у корня яблоко: подходит, съедает и уходит (на дерево не садится).
function appleVisit(s, type, c) {
  if (!applesOnGround(s)) return false;
  const v = addEnt(s, type, 'root', { card: c });
  cp(s);
  eatApple(s, type, v.id);
  removeEnt(s, v.id, 'deck', 'fed');
  return true;
}

// Решение владельца 08.12.2026 (вместо Q-24): бобров змея не кусает и за ними не ползёт.
function biteable(e) {
  // ежа змея не кусает — колючки (7-й круг, 08.12.2026)
  return (LIVING.has(e.type) && !['snake', 'eagle', 'beaver', 'hedgehog'].includes(e.type)) || EGGS.has(e.type);
}

// Змея пугает взрослую птицу (решение владельца 08.12.2026): та перелетает в свободное гнездо
// (самое высокое), иначе — на самую высокую клетку ветки, где можно сесть; некуда — улетает.
function birdScatter(s, snake, x) {
  const row = (c) => (B.locate(s, c) || { row: 0 }).row;
  const nests = B.entsOfType(s, 'nest').filter((n) => n.at !== snake.at && !B.occupantOf(s, n.id) && B.locate(s, n.at));
  let to = null;
  let inn = null;
  if (nests.length) {
    const n = nests.sort((p, q) => row(q.at) - row(p.at) || p.seq - q.seq)[0];
    to = n.at;
    inn = n.id;
  } else {
    const cells = B.allBranchCells(s).map((c) => c.id).filter((c) => c !== snake.at && canBirdSit(s, c));
    if (cells.length) to = cells.sort((p, q) => row(q) - row(p))[0];
  }
  if (to) {
    log(s, 'birdScared', { cell: snake.at, to, toPos: where(s, to), by: x.id });
    x.at = to;
    x.in = inn;
    return;
  }
  removeEnt(s, x.id, 'deck', 'scared');
  log(s, 'birdScared', { cell: snake.at, away: true });
}

// Змея кусает всех живых на клетке (кроме бобра, ежа и взрослой птицы — птицу пугает).
// Съев первую «птицу» — яйцо, красное яйцо или птенца, — сытая уходит с дерева (7-й круг, 08.12.2026;
// раньше съевшая яйцо пропускала ход). Возвращает true, если змеи больше нет на дереве.
const EGGS = new Set(['egg', 'redEgg', 'crowEgg', 'eagleEgg']);
const SNAKE_MEAL = new Set(['egg', 'redEgg', 'chick', 'crowEgg', 'eagleEgg', 'crowChick', 'eagleChick']);
function snakeBite(s, snake) {
  for (const x of B.entsAt(s, snake.at)) {
    if (!s.ents[x.id] || !biteable(x)) continue;
    if (x.type === 'bird') {
      birdScatter(s, snake, x);
      continue;
    }
    removeEnt(s, x.id, 'deck', 'snake');
    if (EGGS.has(x.type)) log(s, 'snakeEatsEgg', { what: x.type, cell: snake.at, by: snake.id });
    else log(s, 'snakeBites', { what: x.type, cell: snake.at, by: snake.id });
    if (SNAKE_MEAL.has(x.type)) {
      removeEnt(s, snake.id, 'deck', 'fed');
      log(s, 'snakeFed', { cell: snake.at });
      return true;
    }
  }
  if (B.entsAt(s, snake.at).some((x) => x.type === 'eagle')) {
    removeEnt(s, snake.id, 'deck', 'eagle');
    log(s, 'eagleRepels', { what: 'snake' });
    return true;
  }
  return false;
}

function actSnake(s, e) {
  const steps = s.fx.snakeFast ? 2 : 1; // осеннее солнце: +1 клетка за ход
  for (let k = 0; k < steps; k++) {
    if (!s.ents[e.id]) return;
    if (snakeBite(s, e)) return;
    if (!s.ents[e.id]) return;
    const targets = B.ents(s).filter((x) => biteable(x) && B.nodeOf(x.at) !== B.nodeOf(e.at));
    const target = B.nearest(s, e.at, targets, (x) => x.at);
    let next;
    if (target) {
      next = B.stepToward(s, e.at, target.at);
      if (target.at === 'bush' && next === 'root') next = 'bush';
    } else {
      next = snakePatrol(s, e);
    }
    if (!next || next === B.nodeOf(e.at)) return;
    e.at = next;
    if (snakeBite(s, e)) return;
  }
}

// Без целей змея ползёт вверх до верха ствола, потом вниз.
function snakePatrol(s, e) {
  const loc = B.locate(s, e.at);
  if (!loc || !s.trunk.length) return null;
  if (loc.kind === 'branch') return B.stepToward(s, e.at, s.trunk[loc.i].id);
  if (loc.kind === 'root' || loc.kind === 'bush') return s.trunk[0].id;
  if (!e.dir) e.dir = 'up';
  if (e.dir === 'up' && loc.i + 1 >= s.trunk.length) e.dir = 'down';
  if (e.dir === 'down' && loc.i === 0) e.dir = 'up';
  const j = e.dir === 'up' ? loc.i + 1 : loc.i - 1;
  return s.trunk[j] ? s.trunk[j].id : null;
}

function actBeaver(s, e) {
  const bu = B.bush(s);
  if (bu) {
    // Есть куст — бобр ест его 2 хода, потом куст исчезает со всем, что на нём.
    bu.eaten = (bu.eaten || 0) + 1;
    log(s, 'beaverEatsBush', { n: bu.eaten, by: e.id });
    if (bu.eaten >= 2) removeEnt(s, bu.id, 'deck', 'beaver', 'eaten');
    return;
  }
  if (!s.trunk.length) {
    removeEnt(s, e.id, 'deck', 'noTrunk'); // TODO(spec): ствола нет — бобр уходит
    return;
  }
  log(s, 'beaverGnaws', { cell: s.trunk[0].id, by: e.id });
  hitTrunk(s, 0, 'beaver', { branchesProtect: true, causeId: e.id });
  if (s.ents[e.id]) e.at = s.trunk.length ? s.trunk[0].id : 'root';
}

function actBeetle(s, e) {
  const loc = B.locate(s, e.at);
  if (!loc || loc.kind !== 'trunk') return removeEnt(s, e.id, 'deck', 'lost');
  const t = s.trunk[loc.i];
  if (t.bark) {
    cardTo(s, t.bark, 'deck');
    t.bark = null;
    log(s, 'beetleEats', { cell: t.id, by: e.id });
  }
  let j = loc.i - 1;
  while (j >= 0 && !s.trunk[j].bark) j--;
  if (j < 0) {
    removeEnt(s, e.id, 'deck', 'noBark');
    return;
  }
  e.at = s.trunk[j].id;
}

// Листоед (tree-v29, вместо омелы): садится на клетку ветки с листом; на следующий ход съедает лист и уходит.
// Пока сидит — ствол не растёт и −1 свет за ход. Его склёвывают птицы.
function actLeafBeetle(s, e) {
  if (e.born >= s.turn) return;
  const at = e.at;
  const b = B.branchCell(s, at);
  const slot = b && (b.leafTop ? 'leafTop' : b.leafBottom ? 'leafBottom' : null);
  if (slot) {
    cardTo(s, b[slot], 'deck');
    b[slot] = null;
    log(s, 'leafBeetleEats', { cell: at, by: e.id });
  }
  removeEnt(s, e.id, 'deck', 'fed');
  log(s, 'leafBeetleLeaves', { cell: at });
}

function caterpillarTargets(s, e) {
  if (e.type === 'caterpillarGreen') {
    const taken = B.entsOfType(s, 'caterpillarGreen').filter((c) => c.id !== e.id);
    return B.allLeaves(s).filter((l) => !taken.some((c) => c.at === l.cell && c.slot === l.slot));
  }
  return freeFlowers(s, null).map((f) => ({ cell: f.at, obj: f.id }));
}

function seatCaterpillar(s, e, spot) {
  e.at = spot.cell;
  if (e.type === 'caterpillarGreen') e.slot = spot.slot;
  else e.in = spot.obj;
}

function actCaterpillar(s, e) {
  // 18.12.2026 (решение владельца): висит на ветке → кокон → бабочка (+1 свет) улетает
  if (e.hang != null) {
    // по одной стадии за ход, даже если существа ходят дважды
    if (!e.cocoon) {
      if (s.turn <= e.hang) return;
      e.cocoon = s.turn;
      log(s, 'cocoonForms', { what: e.type, cell: e.at, by: e.id });
      return;
    }
    if (s.turn <= e.cocoon) return;
    const at = e.at;
    removeEnt(s, e.id, 'deck', 'butterfly');
    if (e.type === 'caterpillarBlack') {
      // tree-v29: чёрная бабочка отнимает свет
      log(s, 'butterflyDark', { what: e.type, cell: at });
      darken(s, 1, 'butterflyBlack', at);
      return;
    }
    let gain = 0;
    if (s.cfg.sap) { gain = Math.min(1, Math.max(0, (s.cfg.sap.cap ?? 99) - s.sap)); s.sap += gain; }
    log(s, gain ? 'butterflyOut' : 'butterflyOutFull', { what: e.type, cell: at, gain }); // свет полный — прибавить некуда
    return;
  }
  if (e.ate) {
    // 10-й круг (решение владельца 10.12.2026): наевшись, гусеница уходит.
    const at = e.at;
    removeEnt(s, e.id, 'deck', 'fed');
    log(s, 'caterpillarLeaves', { what: e.type, cell: at });
    return;
  }
  let ate = false;
  if (e.type === 'caterpillarGreen') {
    const b = B.branchCell(s, e.at);
    if (b && e.slot && b[e.slot]) {
      cardTo(s, b[e.slot], 'deck');
      b[e.slot] = null;
      ate = true;
    }
  } else if (e.in && s.ents[e.in]) {
    const f = e.in;
    e.in = null;
    removeEnt(s, f, 'deck', 'caterpillar');
    ate = true;
  }
  if (ate) {
    e.ate = true;
    log(s, 'caterpillarEats', { what: e.type, cell: e.at, by: e.id });
  }
  const spot = B.nearest(s, e.at, caterpillarTargets(s, e), (x) => x.cell);
  if (spot) seatCaterpillar(s, e, spot);
  else if (!ate) caterpillarNoFood(s, e);
}

// 18.12.2026 (решение владельца): еды нет — гусеница подвешивается к случайной клетке ветки,
// через ход становится коконом, ещё через ход вылетает бабочка (зелёная +1 свет, чёрная −1 — tree-v29).
// Омелы больше нет (tree-v29). Возвращает false, если ветки нет.
function caterpillarNoFood(s, e) {
  e.slot = null;
  e.in = null;
  const cells = B.allBranchCells(s);
  if (!cells.length) {
    if (s.ents[e.id]) removeEnt(s, e.id, 'deck', 'nothingToEat');
    return false;
  }
  // свободная клетка — без другой висящей гусеницы или кокона; если все заняты — любая
  const taken = new Set(Object.values(s.ents).filter((x) => x.id !== e.id && x.hang != null).map((x) => x.at));
  const free = cells.filter((c) => !taken.has(c.id));
  const pool = free.length ? free : cells;
  e.at = pool[randInt(s, pool.length)].id;
  e.hang = s.turn;
  log(s, 'caterpillarHangs', { what: e.type, cell: e.at, by: e.id });
  return true;
}

// tree-v29 (решение владельца 22.12.2026): медведь идёт к улью в дупле, ворошит его и убирает клетку ствола
// вместе с ульем; пчёлы разлетаются и пугают всех зверей и птиц на дереве (кроме насекомых и змеи).
// Яблоки у корня отвлекают: съедает яблоко и уходит.
const INSECTS = new Set(['bee', 'beetle', 'leafBeetle', ...CATERPILLARS]);
function beesScare(s) {
  const gone = [];
  for (const x of B.livingEnts(s).sort((a, b) => a.seq - b.seq)) {
    if (!s.ents[x.id] || INSECTS.has(x.type) || x.type === 'snake') continue;
    gone.push(x.type);
    removeEnt(s, x.id, 'deck', 'bees');
  }
  log(s, 'beesScare', { what: gone, n: gone.length });
}
function actBear(s, e) {
  if (eatApple(s, 'bear', e.id)) {
    cp(s);
    removeEnt(s, e.id, 'deck', 'fed');
    return;
  }
  const hives = B.entsOfType(s, 'hive');
  let goal;
  if (hives.length) {
    goal = B.nearest(s, e.at, hives, (h) => h.at).at;
  } else {
    // Q-19: улья нет — медведь идёт вверх до T10 и уходит.
    if (!s.trunk.length) return removeEnt(s, e.id, 'deck', 'leaves');
    goal = s.trunk[s.trunk.length - 1].id;
    if (e.at === goal) {
      removeEnt(s, e.id, 'deck', 'leaves');
      log(s, 'bearLeaves', { why: 'noHive' });
      return;
    }
  }
  let next = B.stepToward(s, e.at, goal);
  if (next === 'root' && goal === 'bush') next = 'bush';
  if (next !== B.nodeOf(e.at) || next === 'bush') e.at = next;
  if (B.entsAt(s, e.at).some((x) => x.type === 'snake')) {
    removeEnt(s, e.id, 'deck', 'snake'); // при встрече со змеёй погибает
    log(s, 'bearKilled');
    return;
  }
  const hive = B.entsOfType(s, 'hive').find((h) => h.at === e.at);
  if (hive) {
    const i = s.trunk.findIndex((t) => t.id === e.at);
    log(s, 'bearHive', { cell: e.at, by: e.id });
    removeEnt(s, hive.id, 'discard', 'bear');
    if (i >= 0) loseTrunkCell(s, i, 'bear', [e.id]);
    cp(s);
    beesScare(s); // медведь уходит вместе со всеми
    if (s.ents[e.id]) removeEnt(s, e.id, 'deck', 'bees');
    return;
  }
  bearSweep(s, e);
}

// Медведь сметает всё на своём пути в отбой. Клетки ствола не ломает — только то,
// что на них (Q-5а); полные ветки принимают удар на себя (раздел 9).
// TODO(spec Q-5а): стартовую клетку T1 медведь не сметает — только клетки, в которые входит.
function bearSweep(s, bear) {
  const loc = B.locate(s, bear.at);
  if (!loc) return;
  const keep = (x) => x.id === bear.id || x.type === 'hive';
  if (loc.kind === 'trunk') {
    if (branchShield(s, loc.i, 'bear')) return;
    const t = s.trunk[loc.i];
    if (t.bark) {
      cardTo(s, t.bark, 'discard');
      t.bark = null;
    }
    if (t.hollow) t.hollow = null;
  } else if (loc.kind === 'branch') {
    const b = s.trunk[loc.i][loc.side][loc.k];
    cardTo(s, b.leafTop, 'discard');
    cardTo(s, b.leafBottom, 'discard');
    b.leafTop = null;
    b.leafBottom = null;
  }
  for (const x of B.entsAt(s, bear.at)) {
    if (s.ents[x.id] && !keep(x) && !x.in) removeEnt(s, x.id, 'discard', 'bear');
  }
  log(s, 'bearSweeps', { cell: bear.at, by: bear.id });
}

// Лось (решение владельца 08.12.2026): трётся о ствол — каждый ход сдирает кору с одной из двух
// нижних клеток (сначала с нижней); коры там нет — за один ход съедает все орехи (в дуплах и упавшие);
// делать больше нечего — уходит. Рост ствола не останавливает.
function actMoose(s, e) {
  if (eatApple(s, 'moose', e.id)) { // tree-v29: яблоко вместо коры
    cp(s);
    removeEnt(s, e.id, 'deck', 'leaves');
    log(s, 'mooseLeaves');
    return;
  }
  const bu = s.cfg.mooseBush !== false && B.bush(s);
  if (bu) { // tree-v32: куст отвлекает и лося — объедает его (как бобр, за 2 укуса куст пропадает) и уходит
    bu.eaten = (bu.eaten || 0) + 1;
    log(s, 'mooseEatsBush', { n: bu.eaten, by: e.id });
    if (bu.eaten >= 2) removeEnt(s, bu.id, 'deck', 'moose', 'eaten');
    cp(s);
    removeEnt(s, e.id, 'deck', 'leaves');
    log(s, 'mooseLeaves');
    return;
  }
  const t = s.trunk.slice(0, 2).find((x) => x.bark);
  if (t) {
    cardTo(s, t.bark, 'discard');
    t.bark = null;
    log(s, 'mooseBark', { cell: t.id, by: e.id });
    // 14-й круг (решение владельца 16.12.2026): содрал кору — ушёл
    cp(s);
    removeEnt(s, e.id, 'deck', 'leaves');
    log(s, 'mooseLeaves');
    return;
  }
  removeEnt(s, e.id, 'deck', 'leaves');
  log(s, 'mooseLeaves', { why: 'done' });
}

// Ёж: каждый ход съедает самого нижнего короеда или гусеницу на клетках ствола 1–2 и их ветках
// (и голодных у низа ствола); поел — уходит (14-й круг), иначе уходит через HOG_TURNS ходов.
function actHedgehog(s, e) {
  const prey = B.entsOfType(s, 'beetle', ...CATERPILLARS, 'vole').filter((x) => {
    if (x.at === 'root') return true; // полёвка у корня
    const l = B.locate(s, x.at);
    return l && l.row <= 2;
  });
  const p = B.lowest(s, prey, (x) => x.at);
  if (p) {
    const cell = p.at;
    removeEnt(s, p.id, 'deck', 'hedgehog');
    log(s, 'hedgehogEats', { what: p.type, cell, by: e.id });
  }
  if (p || s.turn - e.born >= HOG_TURNS + (applesOnGround(s) ? 1 : 0)) { // 14-й круг: поел — уходит; tree-v29: яблоки у корня — ёж задерживается на ход
    if (p) cp(s);
    removeEnt(s, e.id, 'deck', 'leaves');
    log(s, 'hedgehogLeaves');
  }
}

// Полёвка (8-й круг, 09.12.2026): у корня; пока сидит, ствол не растёт. Найдёт упавшие орехи — съест и уйдёт сытой.
// Уходит, только если её съедят (ёж, змея) или прогонит погода.
function actVole(s, e) {
  if (voleEatsWorm(s, e.id)) { removeEnt(s, e.id, 'deck', 'fed'); return; }
  if (eatApple(s, 'vole', e.id)) { removeEnt(s, e.id, 'deck', 'fed'); return; } // tree-v29: яблоко вместо корня
  const nuts = B.entsOfType(s, 'nutsFallen')[0];
  if (nuts) {
    if (nuts.n > 1) nuts.n--;
    else removeEnt(s, nuts.id, 'deck', 'vole');
    log(s, 'voleEatsNuts', { cell: 'root', by: e.id });
    removeEnt(s, e.id, 'deck', 'fed');
    return;
  }
  if (e.born < s.turn) log(s, 'voleGnaws', { cell: 'root', by: e.id });
}

// 13-й круг: полёвка съедает червей у корня и уходит
function voleEatsWorm(s, by = null) {
  const worm = B.entsOfType(s, 'worm')[0];
  if (!worm) return false;
  removeEnt(s, worm.id, 'deck', 'vole');
  log(s, 'wormsEaten', { what: 'vole', cell: 'root', by: by || undefined });
  return true;
}

// 10-й круг (решения владельца 10.12.2026): пустое гнездо (без птицы и без яиц) приманивает ворону, орла и кукушку.
function emptyNests(s, except = null) {
  return B.entsOfType(s, 'nest').filter((n) => n.id !== except && !B.contents(s, n.id).length && B.locate(s, n.at));
}

// Взять один орех: сначала упавший у корня, потом из дупла. Возвращает клетку или null.
function takeNut(s) {
  const f = B.entsOfType(s, 'nutsFallen')[0];
  if (f) {
    f.n = (f.n ?? 2) - 1;
    if (f.n <= 0) removeEnt(s, f.id, 'deck', 'eaten');
    return 'root';
  }
  const t = s.trunk.find((x) => x.hollow && x.hollow.nuts > 0);
  if (t) {
    t.hollow.nuts--;
    return t.id;
  }
  return null;
}

// Ворона: пустое гнездо → садится; иначе крадёт орех и улетает; иначе сразу отламывает крайнюю клетку
// случайной ветки и улетает. Взрослая ворона из воронёнка делает то же, своё гнездо не считается.
function crowArrive(s, card, exceptNest = null) {
  const nest = B.nearest(s, 'root', emptyNests(s, exceptNest), (n) => n.at);
  if (nest) {
    addEnt(s, 'crow', nest.at, { card, in: nest.id });
    log(s, 'crowTakesNest', { cell: nest.at });
    return;
  }
  // tree-v29: яблоко на ветке ворона уносит вместо ореха и ветки
  const ap = B.lowest(s, B.entsOfType(s, 'apple'), (x) => x.at);
  if (ap) {
    const at = ap.at;
    removeEnt(s, ap.id, 'deck', 'crow');
    log(s, 'crowTakesApple', { cell: at });
    cardTo(s, card, 'deck');
    return;
  }
  const cell = takeNut(s);
  if (cell) {
    log(s, 'crowSteals', { what: 'nut', cell });
    cardTo(s, card, 'deck');
    return;
  }
  const all = [];
  s.trunk.forEach((t, i) => ['L', 'R'].forEach((side) => t[side].length && all.push([i, side])));
  if (all.length) {
    const [i, side] = all[randInt(s, all.length)];
    const br = s.trunk[i][side];
    const tip = br[br.length - 1];
    if (tip.leafTop || tip.leafBottom) {
      // 14-й круг (решение владельца 16.12.2026): листья защищают край ветки — ворона срывает листья и улетает
      const n = (tip.leafTop ? 1 : 0) + (tip.leafBottom ? 1 : 0);
      cardTo(s, tip.leafTop, 'deck');
      cardTo(s, tip.leafBottom, 'deck');
      tip.leafTop = null;
      tip.leafBottom = null;
      log(s, 'crowTearsLeaves', { cell: tip.id, what: n === 2 ? 'two' : 'one' });
      cardTo(s, card, 'deck');
      return;
    }
    log(s, 'crowBreaks', { cell: tip.id });
    removeBranchFrom(s, i, side, br.length - 1, 'deck', 'crow');
    cardTo(s, card, 'deck');
    return;
  }
  cardTo(s, card, 'deck');
  log(s, 'debuffBack', { what: 'crow', why: 'nothingToSteal' });
}

// Ворона или орёл в гнезде: на следующий ход откладывает яйцо и улетает.
function layAndFly(s, e, eggType) {
  if (e.born >= s.turn || !e.in || !s.ents[e.in]) return;
  const nest = s.ents[e.in];
  e.in = null;
  removeEnt(s, e.id, 'deck', 'flewAway');
  addEnt(s, eggType, nest.at, { in: nest.id });
  log(s, 'birdLaysEgg', { what: eggType, cell: nest.at });
}

function actCrow(s, e) {
  return layAndFly(s, e, 'crowEgg');
}

// Воронёнок / орлёнок: на следующий ход вырастает и действует как прилетевшая птица.
function actYoung(s, e, arrive) {
  if (e.born >= s.turn) return;
  const nest = e.in;
  const at = e.at;
  removeEnt(s, e.id, 'deck', 'grows');
  log(s, 'youngGrows', { what: e.type, cell: at });
  arrive(s, null, nest);
}

function actEagle(s, e) {
  if (e.guard) {
    if (s.turn - e.born >= 2) {
      removeEnt(s, e.id, 'deck', 'done');
      log(s, 'eagleLeaves');
    }
    return;
  }
  layAndFly(s, e, 'eagleEgg');
}

function actCuckoo(s, e) {
  if (e.slot === 'hollow') return; // в дупле сидит, пока не прогонят
  const nest = e.in && s.ents[e.in];
  if (nest) {
    addEnt(s, 'redEgg', nest.at, { in: nest.id });
    log(s, 'redEggLaid', { cell: nest.at });
  }
  // Кукушка выходит из гнезда, а красное яйцо остаётся.
  e.in = null;
  removeEnt(s, e.id, 'deck', 'flewAway');
}

function actChick(s, e) {
  e.acts = (e.acts || 0) + 1;
  if (e.acts === 1) {
    // Заменяет собой ближайшее чужое яйцо в гнезде или занимает ближайшее пустое гнездо.
    const eggs = B.entsOfType(s, 'egg', 'crowEgg', 'eagleEgg').filter((x) => x.in && x.in !== e.in);
    const egg = B.nearest(s, e.at, eggs, (x) => x.at);
    if (egg) {
      e.in = egg.in;
      e.at = egg.at;
      removeEnt(s, egg.id, 'deck', 'chick');
      log(s, 'chickReplacesEgg', { cell: e.at });
      return;
    }
    const n = B.nearest(s, e.at, emptyNests(s, e.in), (x) => x.at);
    if (n) {
      e.in = n.id;
      e.at = n.at;
      log(s, 'chickTakesNest', { cell: e.at });
    }
    return;
  }
  // На следующий ход кукушонок становится кукушкой и повторяет цикл.
  const nest = e.in;
  const at = e.at;
  removeEnt(s, e.id, 'deck', 'grows');
  if (nest && s.ents[nest]) {
    addEnt(s, 'cuckoo', at, { in: nest });
    log(s, 'chickGrows', { cell: at });
  }
}


// ---------------------------------------------------------------- конец хода

function endOfTurn(s) {
  for (const w of B.entsOfType(s, 'woodpecker').sort((a, b) => a.seq - b.seq)) {
    const t = B.trunkCell(s, w.at);
    if (t && !w.madeHollow && !t.hollow) {
      t.hollow = { nuts: 0 };
      w.madeHollow = true;
      log(s, 'hollowMade', { cell: t.id, by: w.id });
    }
    // Q-14: короедов нет — делает дупло и замешивается в колоду.
    if (!B.entsOfType(s, 'beetle', 'fungus').length) {
      removeEnt(s, w.id, 'deck', 'done');
      log(s, 'woodpeckerLeaves');
    }
    cp(s);
  }
  for (const q of B.entsOfType(s, 'squirrel').sort((a, b) => a.seq - b.seq)) {
    const t = B.trunkCell(s, q.at);
    if (!t || !t.hollow) continue;
    if (s.cfg.nutEach) {
      // 10-й круг (решение владельца 10.12.2026): белка каждый ход роняет один орех к корню
      log(s, 'nut', { cell: t.id, n: 1, by: q.id });
      nutsFall(s, t, 1);
      cp(s);
      continue;
    }
    // Решение владельца 07.12.2026 (вместо Q-22): белка в дупле приносит 1 орех за ход, листья не нужны.
    t.hollow.nuts++;
    log(s, 'nut', { cell: t.id, n: t.hollow.nuts, by: q.id });
    cp(s);
    if (t.hollow.nuts >= 2) {
      nutsFall(s, t);
      cp(s);
    }
  }
}

function nutsFall(s, t, n = 2) {
  t.hollow.nuts = 0;
  // Q-28: и в любом случае на следующий ход из орехов вырастает куст.
  const pile = B.entsOfType(s, 'nutsFallen')[0];
  if (pile && s.cfg.nutEach) pile.n = (pile.n ?? 2) + n;
  else addEnt(s, 'nutsFallen', 'root', { n });
  log(s, 'nutsFall', { cell: t.id });
}

// ---------------------------------------------------------------- фаза дебафа

// 14-й круг: вредители этого хода вытягиваются в начале хода (без повторов между собой и с теми, кто уже на дереве)
function drawPestForecast(s, turn = s.turn, exclude = null) {
  if (turn <= s.cfg.calmTurns || turn > TURNS) return [];
  const n = s.cfg.debuffs[SEASONS.indexOf(seasonOf(turn))];
  const out = [];
  const held = [];
  const taken = (c) => (!exclude && B.entsOfType(s, s.cards[c].type).length > 0) || out.some((o) => s.cards[o].type === s.cards[c].type) || (exclude || []).some((o) => s.cards[o].type === s.cards[c].type);
  for (let k = 0; k < n; k++) {
    let c = draw(s, 'debuff', k === 0 ? s.boost.debuff : null);
    for (let t = 0; c && taken(c) && t < 6; t++) { held.push(c); c = draw(s, 'debuff'); }
    if (c && !taken(c)) out.push(c);
    else if (c) held.push(c);
  }
  s.boost.debuff = null;
  for (const h of held) s.decks.debuff.push(h);
  return out;
}

function debuffPhase(s) {
  s.ph = 'debuff';
  const fcMode = s.cfg.pestForecast && s.fc && s.fc.debuffs;
  let c = fcMode ? s.fc.debuffs.shift() : draw(s, 'debuff', s.boost.debuff);
  if (!fcMode) s.boost.debuff = null;
  if (!c) return;
  // 8-й круг (09.12.2026): одинаковых вредителей на дереве — не больше одного; лишний возвращается в колоду,
  // вместо него тянется другой.
  const onTree = (cc) => B.entsOfType(s, s.cards[cc].type).length > 0;
  if (fcMode && onTree(c)) {
    // с прогнозом замены не бывает: такой уже на дереве — карта уходит в колоду
    s.decks.debuff.push(c);
    log(s, 'debuffSwap', { what: [s.cards[c].type] });
    return;
  }
  if (onTree(c)) {
    const held = [];
    for (let k = 0; c && onTree(c) && k < 6; k++) {
      held.push(c);
      c = draw(s, 'debuff');
    }
    for (const h of held) s.decks.debuff.push(h);
    log(s, 'debuffSwap', { what: [...new Set(held.map((h) => s.cards[h].type))] });
    if (!c || onTree(c)) return;
  }
  const type = s.cards[c].type;
  bump(s.stats.drawn, type);
  const entry = log(s, 'debuff', { what: type });
  s.eggIdle = false;
  placeDebuff(s, c, type);
  if (s.eggIdle) {
    s.eggIdle = false;
    const pe = B.ents(s).find((x) => x.card === c);
    if (pe) pe.idle = 1;
  }
  // куда сел дебаф (если сел) — для журнала
  if (entry) {
    const e = B.ents(s).find((x) => x.card === c);
    entry.placed = !!e;
    if (e) {
      entry.pos = where(s, e.at);
      entry.hungry = !!e.hungry;
    }
  }
  cp(s);
}

function placeDebuff(s, c, type) {
  const back = (why) => {
    cardTo(s, c, 'deck');
    log(s, 'debuffBack', { what: type, why });
  };
  if (type === 'hurricane') return hurricane(s, c); // ураган — не зверь: ни дым, ни огонь, ни орёл ему не мешают
  if (s.fx.smoke && type !== 'beetle' && type !== 'fungus') return back('smoke'); // Q-35; tree-v29: короеду и трутовику дым не мешает
  if (s.fx.fireRing && ['beaver', 'bear', 'snake'].includes(type)) return back('fireRing');
  if (s.flood && POND_STOPS.has(type)) return back('pond');
  if (s.fx.ice === s.turn && s.cfg.iceBlock.includes(type)) return back('ice');
  if (B.eagleGuard(s) && type === 'snake') return back('eagle');
  if ((type === 'beaver' || type === 'moose') && (B.entsOfType(s, 'bee').some((x) => x.guard) || B.bush(s)?.hive)) return back('beeBush');
  if (B.entsOfType(s, 'owl').length && ['crow', 'vole'].includes(type)) return back('owl');
  const bottom = s.trunk[0];
  const ant = B.entsOfType(s, 'anthill')[0];
  if (ant && ANTHILL_CHASES.has(type)) {
    // муравьи ловят пришедшую гусеницу или листоеда; медведь разоряет муравейник и уходит (tree-v32)
    removeEnt(s, ant.id, 'deck', 'used');
    log(s, type === 'bear' ? 'bearAnthill' : 'anthillGone', { why: 'used', what: type });
    return back('anthill');
  }
  // упавшие яйца отвлекают пришедших (решение владельца 10.12.2026)
  const eggs = s.cfg.eggFall ? s.groundEggs || 0 : 0;
  if (eggs > 0 && s.cfg.eggOne.includes(type)) {
    s.groundEggs -= 1;
    log(s, 'eggsGone', { what: type, n: 1 });
    cardTo(s, c, 'deck'); // съел и ушёл — на дерево не попадает
    return undefined;
  }
  if (eggs > 0 && s.cfg.eggTwo.includes(type)) {
    if (eggs >= 2) {
      s.groundEggs -= 2;
      log(s, 'eggsGone', { what: type, n: 2 });
      cardTo(s, c, 'deck');
      return undefined;
    }
    s.groundEggs -= 1;
    log(s, 'eggsStay', { what: type, n: 1 });
    s.eggIdle = true;
  }
  // Q-37: голодный короед или гусеница не уходит, а садится на низ ствола и на следующий ход грызёт его
  const hungry = () => {
    if (!s.cfg.hungry || !bottom) return false;
    addEnt(s, type, bottom.id, { card: c, hungry: true });
    log(s, 'hungryArrives', { what: type, cell: bottom.id });
    return true;
  };
  switch (type) {
    case 'snake': {
      if (!bottom) return back('noTrunk');
      const sn = addEnt(s, 'snake', bottom.id, { card: c, dir: 'up' });
      snakeBite(s, sn);
      return undefined;
    }
    case 'beaver':
      if (!bottom) return back('noTrunk');
      addEnt(s, 'beaver', bottom.id, { card: c });
      return undefined;
    case 'beetle': {
      const top = [...s.trunk].reverse().find((t) => t.bark);
      if (!top) return hungry() || back('noBark');
      addEnt(s, 'beetle', top.id, { card: c });
      return undefined;
    }
    case 'caterpillarGreen':
    case 'caterpillarBlack': {
      const probe = { id: null, type };
      const spots = caterpillarTargets(s, probe);
      const spot = B.lowest(s, spots, (x) => x.cell, (x) => (x.slot === 'leafBottom' ? 0 : 1));
      if (spot) {
        const e = addEnt(s, type, spot.cell, { card: c });
        seatCaterpillar(s, e, spot);
        return undefined;
      }
      // 18.12.2026: ствол гусеницы больше не грызут — кокон на ветке
      if (!B.allBranchCells(s).length) return back('nothingToEat');
      const e = addEnt(s, type, null, { card: c });
      caterpillarNoFood(s, e);
      return undefined;
    }
    case 'bear':
      if (!bottom) return back('noTrunk');
      if (appleVisit(s, 'bear', c)) return undefined;
      for (const m of B.entsOfType(s, 'moose')) {
        removeEnt(s, m.id, 'deck', 'bearChase'); // своя причина: не «медведь смёл», а «прогнал»
        log(s, 'mooseLeaves', { why: 'bear' });
      }
      addEnt(s, 'bear', bottom.id, { card: c });
      return undefined;
    case 'moose': {
      // Лось: при появлении сразу топчет траву; дальше — actMoose. Медведь рядом — не подходит.
      if (!bottom) return back('noTrunk');
      if (B.entsOfType(s, 'bear').length) return back('bear');
      for (const g of B.entsOfType(s, 'grass')) {
        removeEnt(s, g.id, 'deck', 'trampled');
        log(s, 'mooseTramples', { cell: 'root' });
      }
      if (appleVisit(s, 'moose', c)) return undefined;
      addEnt(s, 'moose', 'root', { card: c });
      return undefined;
    }
    case 'vole':
      if (!bottom) return back('noTrunk');
      if (B.entsOfType(s, 'hedgehog').length) return back('hedgehog');
      if (!B.entsOfType(s, 'worm').length && appleVisit(s, 'vole', c)) return undefined;
      { const v = addEnt(s, 'vole', 'root', { card: c });
        if (B.entsOfType(s, 'worm').length) { cp(s); voleEatsWorm(s, v.id); removeEnt(s, v.id, 'deck', 'fed'); } }
      return undefined;
    case 'crow':
      return crowArrive(s, c);
    case 'leafBeetle': {
      const cells = B.allBranchCells(s).filter((b) => (b.leafTop || b.leafBottom) && !B.entsAt(s, b.id).some((x) => x.type === 'leafBeetle'));
      const spot = B.lowest(s, cells, (b) => b.id);
      if (!spot) return back('noLeaf');
      addEnt(s, 'leafBeetle', spot.id, { card: c, slot: 'leaf' });
      return undefined;
    }
    case 'fungus': {
      const tc = s.trunk.find((x) => !x.bark && !B.entsAt(s, x.id).some((y) => y.type === 'fungus'));
      if (!tc) return back('allBark');
      addEnt(s, 'fungus', tc.id, { card: c });
      return undefined;
    }
    case 'wolf':
      return wolf(s, c);
    case 'fox':
      return fox(s, c);
    case 'boar':
      return boar(s, c);
    case 'eagle':
      return eagleArrive(s, c);
    case 'cuckoo':
      return cuckooArrives(s, c, back);
    default:
      return back('unknown');
  }
}

// Кого прогоняет муравейник (одного — 11-й круг).
// tree-v32 (решение владельца 22.12.2026: бобра, лося и волка муравьи не гонят): муравьи ловят гусениц и листоедов,
// а пришедший медведь разоряет муравейник вместо дерева и уходит.
const ANTHILL_CHASES = new Set(['caterpillarGreen', 'caterpillarBlack', 'leafBeetle', 'bear']);

// Волк (решение владельца 08.12.2026): при появлении прогоняет бобра (того, кто пришёл раньше всех),
// потом воет — все птицы на клетках ствола 1–4 и их ветках улетают прочь; и волк уходит.
// 10-й круг (решение владельца 10.12.2026): клетки 1–5, ворона и воронёнок тоже; орла не пугает.
const WOLF_SCARES = new Set(['bird', 'chick', 'woodpecker', 'cuckoo', 'crow', 'crowChick']);
function wolf(s, c) {
  cardTo(s, c, 'deck');
  const bv = B.entsOfType(s, 'beaver').sort((p, q) => p.seq - q.seq)[0];
  if (bv) {
    const cell = bv.at;
    removeEnt(s, bv.id, 'deck', 'wolfChase');
    log(s, 'wolfChases', { cell });
  }
  // tree-v29: кто сидит в гнезде — того волк не прогоняет
  const gone = [];
  for (const x of B.ents(s).sort((p, q) => p.seq - q.seq)) {
    if (!s.ents[x.id] || !WOLF_SCARES.has(x.type) || x.in) continue;
    const loc = B.locate(s, x.at);
    if (loc && loc.row >= 1 && loc.row <= 5) gone.push(x);
  }
  log(s, 'wolfHowls', { n: gone.length });
  for (const x of gone) removeEnt(s, x.id, 'deck', 'wolf');
}

// Лиса (tree-v33, решение владельца 22.12.2026) — нейтральная гостья: у корня съедает полёвку и упавшие яйца,
// пугает ежа, прогоняет бобра (того, кто пришёл раньше всех) — и уходит. На дерево не садится.
function fox(s, c) {
  const f = addEnt(s, 'fox', 'root', { card: c });
  cp(s);
  const voles = B.entsOfType(s, 'vole'), hogs = B.entsOfType(s, 'hedgehog');
  const bv = B.entsOfType(s, 'beaver').sort((p, q) => p.seq - q.seq)[0];
  const eggs = s.groundEggs || 0;
  log(s, 'foxVisits', { n: voles.length + hogs.length + eggs + (bv ? 1 : 0), cell: 'root' });
  for (const v of voles) { removeEnt(s, v.id, 'deck', 'fox'); log(s, 'foxEats', { what: 'vole', cell: 'root' }); }
  if (eggs) { s.groundEggs = 0; log(s, 'foxEats', { what: 'egg', n: eggs, cell: 'root' }); }
  for (const h of hogs) { removeEnt(s, h.id, 'deck', 'foxScare'); log(s, 'foxScaresHog', { cell: 'root' }); }
  if (bv) { const cell = bv.at; removeEnt(s, bv.id, 'deck', 'foxChase'); log(s, 'foxChases', { cell }); }
  removeEnt(s, f.id, 'deck', 'leaves');
}

// Кабан (tree-v33, решение владельца 22.12.2026) — нейтральный гость: роет у корня и съедает всё, что там есть:
// полёвку, упавшие яблоки и орехи, червей и траву — и уходит. На дерево не садится.
function boar(s, c) {
  const b = addEnt(s, 'boar', 'root', { card: c });
  cp(s);
  const food = B.entsOfType(s, 'vole', 'applesFallen', 'nutsFallen', 'worm', 'grass');
  log(s, 'boarDigs', { n: food.length, cell: 'root' });
  for (const x of food) {
    const n = x.type === 'applesFallen' ? x.t.length : x.type === 'nutsFallen' ? x.n ?? 2 : 1;
    removeEnt(s, x.id, 'deck', 'boar');
    log(s, 'boarEats', { what: x.type, n, cell: 'root' });
  }
  removeEnt(s, b.id, 'deck', 'leaves');
}

// Ураган (решение владельца 08.12.2026): сдувает все листья.
function hurricane(s, c) {
  cardTo(s, c, 'deck');
  let n = 0;
  for (const b of B.allBranchCells(s)) {
    for (const slot of ['leafTop', 'leafBottom']) {
      if (!b[slot]) continue;
      cardTo(s, b[slot], 'deck');
      b[slot] = null;
      n++;
    }
  }
  log(s, 'hurricane', { n });
  blowNuts(s);
  blowApples(s, 'hurricane');
  bearsBlown(s, 'hurricane');
  if (s.groundEggs) {
    log(s, 'eggsWashed', { n: s.groundEggs, cause: 'hurricane' });
    s.groundEggs = 0;
  }
}

// 10-й круг: ураган уносит все орехи — и в дуплах, и упавшие.
function blowNuts(s) {
  let n = 0;
  for (const t of s.trunk) if (t.hollow && t.hollow.nuts) { n += t.hollow.nuts; t.hollow.nuts = 0; }
  for (const f of B.entsOfType(s, 'nutsFallen')) { n += f.n ?? 2; removeEnt(s, f.id, 'deck', 'hurricane'); }
  if (n) log(s, 'nutsBlown', { n });
}

// tree-v29: ветер и ураган уносят упавшие яблоки.
function blowApples(s, cause) {
  const p = B.entsOfType(s, 'applesFallen')[0];
  if (!p) return;
  log(s, 'applesBlown', { n: p.t.length, cell: 'root', cause });
  removeEnt(s, p.id, 'deck', 'wind');
}

// 10-й круг: ветер (кроме лета) и ураган прогоняют медведя с дерева.
function bearsBlown(s, cause) {
  for (const b of B.entsOfType(s, 'bear')) {
    const cell = b.at;
    removeEnt(s, b.id, 'deck', cause);
    log(s, 'bearBlown', { cell, cause });
  }
}

function hungryBite(s, e) {
  if (CATERPILLARS.has(e.type)) {
    const spot = B.nearest(s, e.at, caterpillarTargets(s, e), (x) => x.cell);
    if (spot) {
      e.hungry = false; // появилась еда — дальше как обычная гусеница
      seatCaterpillar(s, e, spot);
      return undefined;
    }
    e.hungry = false;
    caterpillarNoFood(s, e);
    return undefined;
  }
  if (!s.trunk.length) return removeEnt(s, e.id, 'deck', 'noTrunk');
  log(s, 'hungryBites', { what: e.type, cell: s.trunk[0].id, by: e.id });
  hitTrunk(s, 0, e.type, { causeId: e.id });
  removeEnt(s, e.id, 'deck', 'fed');
  log(s, 'hungryDone', { what: e.type });
  return undefined;
}

function topmost(s, list) {
  let best = null;
  let bestRow = -1;
  for (const e of list) {
    const loc = B.locate(s, e.at);
    const row = loc ? loc.row : -1;
    if (row > bestRow) {
      best = e;
      bestRow = row;
    }
  }
  return best;
}

// 10-й круг (решения владельца 10.12.2026): орёл забирает змею, иначе бобра, иначе случайную птицу
// (помощника или вредителя); иначе садится в пустое гнездо, откладывает яйцо и улетает;
// гнезда нет — сторожит верхушку 2 хода. Взрослый орёл из орлёнка делает то же.
const EAGLE_PREY_BIRDS = ['bird', 'woodpecker', 'cuckoo', 'crow', 'chick', 'crowChick'];
function eagleArrive(s, card, exceptNest = null) {
  let prey = topmost(s, B.entsOfType(s, 'snake')); // tree-v32: бобра орёл не поднимет
  if (!prey) {
    const birds = B.entsOfType(s, ...EAGLE_PREY_BIRDS).sort((a, b) => a.seq - b.seq);
    if (birds.length) prey = birds[randInt(s, birds.length)];
  }
  if (prey) {
    const cell = prey.at;
    removeEnt(s, prey.id, 'deck', 'eagle');
    log(s, 'eagleTakes', { what: prey.type, cell });
    cardTo(s, card, 'deck');
    return;
  }
  const nest = B.nearest(s, 'root', emptyNests(s, exceptNest), (n) => n.at);
  if (nest) {
    addEnt(s, 'eagle', nest.at, { card, in: nest.id });
    log(s, 'eagleTakesNest', { cell: nest.at });
    return;
  }
  if (!s.trunk.length) return cardTo(s, card, 'deck');
  addEnt(s, 'eagle', s.trunk[s.trunk.length - 1].id, { card, guard: true });
  log(s, 'eagleGuards');
}

// 10-й круг (решение владельца 10.12.2026): кукушка занимает пустое гнездо (как раньше — красное яйцо);
// гнезда нет — занимает свободное дупло (белку не трогает, 18.12.2026) и сидит, пока не прогонят;
// нет и дупла — съедает орех и улетает.
function cuckooArrives(s, c, back) {
  const worm = B.entsOfType(s, 'worm')[0];
  if (worm) { // 13-й круг: кукушка съедает червей и улетает
    removeEnt(s, worm.id, 'deck', 'cuckoo');
    log(s, 'wormsEaten', { what: 'cuckoo', cell: 'root' });
    cardTo(s, c, 'deck');
    return undefined;
  }
  const nest = B.nearest(s, 'root', emptyNests(s), (n) => n.at);
  if (nest) {
    addEnt(s, 'cuckoo', nest.at, { card: c, in: nest.id });
    log(s, 'cuckooTakesNest', { cell: nest.at });
    return undefined;
  }
  // 18.12.2026 (решение владельца): кукушка белку не трогает — садится только в свободное дупло
  const hol = s.trunk.filter((t) => t.hollow && !hollowBusy(s, t.id));
  if (hol.length) {
    const t = hol[0];
    addEnt(s, 'cuckoo', t.id, { card: c, slot: 'hollow' });
    log(s, 'cuckooTakesHollow', { cell: t.id });
    return undefined;
  }
  // tree-v33 (решение владельца 22.12.2026): нет ни пустого гнезда, ни дупла — крадёт яйцо из гнезда и улетает
  const egg = B.nearest(s, 'root', B.entsOfType(s, 'egg').filter((x) => x.in), (x) => x.at);
  if (egg) {
    const cell = egg.at;
    removeEnt(s, egg.id, 'deck', 'cuckooSteal');
    log(s, 'cuckooStealsEgg', { cell });
    cardTo(s, c, 'deck');
    return undefined;
  }
  return back('noNest'); // tree-v32: орехи кукушка не ест
}

// ---------------------------------------------------------------- фаза погоды

function weatherPhase(s) {
  s.ph = 'weather';
  // погода хода — та, что была в прогнозе
  const c = (s.fc && s.fc.weather) || drawWeather(s);
  s.fc = { weather: null };
  if (!c) return;
  const type = s.cards[c].type;
  const season = seasonOf(s.turn);
  s.track.push(weatherShown(type, season));
  bump(s.stats.drawn, `${type}:${season}`);
  log(s, 'weather', { what: weatherShown(type, season), season });
  if (type === 'rain' && (s.fx.wildfire || s.fx.fireRing)) {
    s.fx.wildfire = false; // дождь тушит любой пожар в любом сезоне
    s.fx.fireRing = false;
    log(s, 'fireOut', { cause: 'rain' });
  }
  if (type === 'rain') {
    // дождь в любое время года прогоняет лося (решение владельца 08.12.2026)
    for (const m of B.entsOfType(s, 'moose')) {
      removeEnt(s, m.id, 'deck', 'rain');
      log(s, 'mooseLeaves', { why: 'rain' });
    }
    // дождь весной и летом растит ствол на клетку, если рост сейчас не запрещён (решение 08.12.2026)
    // 11-й круг (решение владельца 14.12.2026): на 2 клетки
    if ((season === 'spring' || season === 'summer') && !growthBlocked(s)) for (let k = s.cfg.rainGrow; k > 0; k--) growTrunk(s, 'rain');
  }
  const living = () => B.livingEnts(s);
  if (type === 'wind') blowApples(s, 'wind'); // tree-v29
  if (type === 'lightning') darken(s, 2, 'storm'); // tree-v29: гроза — −2 света
  switch (`${type}:${season}`) {
    case 'rain:spring':
      give(s, draw(s, 'leaf'), 'rain');
      give(s, draw(s, 'leaf'), 'rain');
      break;
    case 'rain:summer':
      give(s, draw(s, 'branch'), 'rain');
      break;
    case 'rain:autumn': // ливень (Q-30): остаются ствол, кора, ветки, листья, дупло
      // 11-й круг (решение владельца 14.12.2026): из дупла ливень никого не смывает
      for (const e of B.ents(s)) if (s.ents[e.id] && e.slot !== 'hollow') removeEnt(s, e.id, 'deck', 'downpour');
      for (const t of s.trunk) if (t.hollow) t.hollow.nuts = 0;
      if (s.groundEggs) {
        log(s, 'eggsWashed', { n: s.groundEggs, cause: 'downpour' });
        s.groundEggs = 0;
      }
      break;
    case 'rain:winter':
      s.moveBonus -= 1; // снег
      break;
    case 'sun:spring':
      give(s, takeFromDeck(s, 'buff', 'flower'), 'sun');
      give(s, draw(s, 'leaf'), 'sun');
      break;
    case 'sun:summer': {
      // Q-31: игрок убирает одну крайнюю клетку любой ветки.
      const options = [];
      for (const t of s.trunk) for (const side of ['L', 'R']) if (t[side].length) options.push(t[side][t[side].length - 1].id);
      if (options.length) s.pending = { type: 'removeBranchCell', options };
      break;
    }
    case 'sun:autumn':
      s.fx.snakeFast = true;
      break;
    case 'sun:winter':
      // 10-й круг (решение владельца 12.12.2026): оттепель — ствол +1, если рост сейчас не запрещён
      // (было: существа ходят дважды).
      if (!growthBlocked(s)) growTrunk(s, 'thaw');
      else log(s, 'thawNoGrow');
      break;
    case 'wind:spring':
      s.boost.buff = { bird: 2 }; // Q-32 (tree-v32: медведя ветер не прогоняет)
      break;
    case 'wind:summer':
      s.boost.debuff = { beaver: 2, bear: 2 };
      break;
    case 'wind:autumn':
      for (const b of B.allBranchCells(s)) {
        cardTo(s, b.leafTop, 'deck');
        cardTo(s, b.leafBottom, 'deck');
        b.leafTop = null;
        b.leafBottom = null;
      }
      for (const e of B.entsOfType(s, 'nest', 'flower', 'apple')) if (s.ents[e.id]) removeEnt(s, e.id, 'deck', 'wind'); // улей в дупле ветер не трогает (tree-v29)
      s.fx.smoke = false;
      break;
    case 'wind:winter':
      for (const e of living()) if (s.ents[e.id]) removeEnt(s, e.id, 'deck', 'wind');
      break;
    case 'lightning:spring': // гром
      for (const e of living()) if (s.ents[e.id] && e.type !== 'snake') removeEnt(s, e.id, 'deck', 'thunder');
      break;
    case 'lightning:summer':
    case 'lightning:autumn': {
      // 10-й круг (решение владельца 12.12.2026): молния бьёт в верхушку — верхняя клетка ствола теряется,
      // кора на ней принимает удар (было: пропадает случайная ветка).
      const i = s.trunk.length - 1;
      if (i < 0) break;
      log(s, 'lightningTop', { cell: s.trunk[i].id });
      hitTrunk(s, i, 'lightning');
      break;
    }
    case 'lightning:winter':
      for (const t of s.trunk) {
        if (t.bark) {
          cardTo(s, t.bark, 'deck');
          t.bark = null;
        }
      }
      log(s, 'barkStripped');
      break;
    case 'wildfire:spring':
      // Решение 03.12.2026: пожар начинает жечь со следующего хода (в фазе существ),
      // чтобы игрок успел положить кору.
      s.fx.wildfire = true;
      s.fx.fireBurns = 0;
      log(s, 'fireStarts');
      break;
    case 'wildfire:summer': {
      // TODO(spec): «2 случайные клетки ствола» выбираются среди клеток с ветками.
      const idx = s.trunk.map((t, i) => i).filter((i) => s.trunk[i].L.length || s.trunk[i].R.length);
      const chosen = [];
      while (chosen.length < 2 && idx.length) chosen.push(idx.splice(randInt(s, idx.length), 1)[0]);
      const ids = chosen.map((i) => s.trunk[i].id);
      for (const id of ids) {
        const i = s.trunk.findIndex((t) => t.id === id);
        log(s, 'fireBranches', { cell: id });
        loseBranch(s, i, 'L', 'discard', 'fire', true);
        loseBranch(s, i, 'R', 'discard', 'fire', true);
      }
      break;
    }
    case 'wildfire:autumn':
      s.fx.smoke = true;
      break;
    case 'wildfire:winter':
      // 10-й круг (решение владельца 10.12.2026): зимой пожара нет — гололёд: следующий ход снизу к дереву
      // не подходят бобр, медведь, лось, змея, волк.
      s.fx.ice = s.turn + 1;
      log(s, 'iceStarts');
      break;
    default:
      break;
  }
}

// ---------------------------------------------------------------- помощь UI и боту

export function canEnd(s) {
  return s.phase === 'player' && s.hand.length <= (s.cfg.handMax || HAND_MAX);
}

export function cardType(s, cardId) {
  return s.cards[cardId]?.type;
}
