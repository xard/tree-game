// Боты для headless-симулятора. Бот видит только публичное API движка.

import { applyAction, legalTargets, cardPrice, driveList } from '../src/engine/engine.js';
import { HAND_MAX, seasonOf } from '../src/engine/cards.js';
import * as B from '../src/engine/board.js';

// Простой детерминированный ГПСЧ бота (отдельно от RNG партии).
function botRng(seed) {
  let x = (seed * 2654435761) >>> 0 || 1;
  return () => {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    return x / 4294967296;
  };
}

// Случайный бот: разыгрывает случайные карты на случайные цели.
export function randomBot(seed) {
  const r = botRng(seed);
  return {
    name: 'random',
    choose(s, options) {
      return options[Math.floor(r() * options.length)];
    },
    turn(s) {
      for (let guard = 0; guard < 20; guard++) {
        const dl = driveList(s);
        if (dl.length && r() < 0.25) { s = applyAction(s, { type: 'drive', id: dl[Math.floor(r() * dl.length)].id }); continue; }
        const playable = s.hand.filter((c) => legalTargets(s, c).length);
        if (!playable.length || r() < 0.1) break;
        const card = playable[Math.floor(r() * playable.length)];
        const ts = legalTargets(s, card);
        s = applyAction(s, { type: 'play', card, target: ts[Math.floor(r() * ts.length)] });
      }
      while (s.hand.length > (s.cfg.handMax || HAND_MAX)) s = applyAction(s, { type: 'discard', card: s.hand[0] });
      return s;
    },
  };
}

// Бот с простыми эвристиками: защищает низ ствола, строит полные ветки снизу,
// кладёт листья, держит кусты и ульи против бобра.
const PRIORITY = ['bark', 'worm', 'owl', 'branch', 'grass', 'bush', 'hedgehog', 'anthill', 'leaf', 'flower', 'bee', 'nest', 'bird', 'woodpecker', 'squirrel'];

// «Без карт»: ничего не кладёт, только сбрасывает лишнее.
export const idleBot = {
  name: 'idle',
  choose: (s, o) => o[0],
  turn(s) {
    while (s.hand.length > (s.cfg.handMax || HAND_MAX)) s = applyAction(s, { type: 'discard', card: s.hand[0] });
    return s;
  },
};

// Что придержать на руке, глядя на прогноз погоды (6-й круг, 08.12.2026).
function holdSet(s) {
  const hold = new Set();
  const w = s.fc && s.fc.weather && s.cards[s.fc.weather].type;
  const key = w ? `${w}:${seasonOf(s.turn)}` : '';
  const LIVE = ['bird', 'bee', 'woodpecker', 'squirrel', 'hedgehog'];
  if (key === 'wind:autumn') ['leaf', 'nest', 'flower'].forEach((x) => hold.add(x));
  if (key === 'wind:winter' || key === 'lightning:spring') LIVE.forEach((x) => hold.add(x));
  if (key === 'rain:autumn') [...LIVE, 'nest', 'flower', 'bush', 'grass', 'anthill'].forEach((x) => hold.add(x));
  if (key === 'lightning:winter') hold.add('bark');
  return hold;
}

// Погода, которую стоит сменить, отдав карту.
function badWeather(s, type) {
  const key = `${type}:${seasonOf(s.turn)}`;
  const leaves = B.allLeaves(s).length;
  const branches = B.branchCount(s);
  switch (key) {
    case 'wildfire:spring': return s.trunk.length >= 3;
    case 'wind:autumn': return leaves >= 4;
    case 'wildfire:summer': return branches >= 3;
    case 'lightning:summer': case 'lightning:autumn': return branches >= 4;
    case 'rain:autumn': return B.ents(s).length >= 4;
    case 'lightning:winter': return s.trunk.filter((t) => t.bark).length >= 2;
    default: return false;
  }
}

function scoreTarget(s, type, t) {
  const loc = B.locate(s, t.cell === 'bush' || t.cell === 'root' ? t.cell : t.cell);
  const row = loc ? loc.row : 0;
  switch (type) {
    case 'bark':
    case 'branch': {
      // ниже — лучше; продолжать ветку лучше, чем начинать новую
      const tc = B.trunkCell(s, t.cell);
      const ext = tc && tc[t.side] && tc[t.side].length ? 5 : 0;
      // пышная крона (18.12.2026): 2 ветки по 3 клетки — ствол растёт на 2; тянем самые длинные ветки до 3
      let crown = 0;
      const len = s.cfg.crownLen;
      if (type === 'branch' && tc && len) {
        let long = 0;
        for (const x of s.trunk) for (const sd of ['L', 'R']) if (x[sd].length >= len) long++;
        const have = tc[t.side].length;
        if (long < (s.cfg.crownCount || 2) && have > 0 && have < len) crown = 10 + have * 8;
      }
      return 100 - row * 3 + ext + crown;
    }
    case 'leaf':
      return 100 - row + (t.slot === 'leafBottom' ? 1 : 0);
    case 'flower':
      return t.cell === 'bush' ? 120 : 100 - row;
    case 'bird': { // сначала в пустое гнездо
      const o = B.cellObject(s, t.cell);
      return 100 - row + (o && o.type === 'nest' ? 30 : 0);
    }
    case 'bee': // вторая пчела на цветок — улей сразу
      return 100 + (t.obj && B.contents(s, t.obj).some((x) => x.type === 'bee') ? 30 : 0);
    default:
      return 100 - row;
  }
}

// 10-й круг: пустое гнездо приманивает ворону, орла, кукушку — разумная игра кладёт гнездо только под птицу.
function botTargets(s, c) {
  const ts = legalTargets(s, c);
  if (s.cards[c].type !== 'nest') return ts;
  return ts.filter((t) => { const cr = B.cellCreature(s, t.cell); return cr && cr.type === 'bird'; });
}

export function greedyBot(seed) {
  const r = botRng(seed);
  // чем больше — тем менее нужна карта
  const val = (s, c) => {
    let v = PRIORITY.indexOf(s.cards[c].type);
    if (v < 0) v = PRIORITY.length;
    if (!legalTargets(s, c).length) v += 6;
    return v;
  };
  const worst = (s, list) => list.reduce((a, b) => (val(s, b) > val(s, a) ? b : a));
  return {
    name: 'greedy',
    choose(s, options) {
      // убрать клетку ветки без листьев и объектов, повыше
      let best = options[0];
      let bestScore = -Infinity;
      for (const id of options) {
        const b = B.branchCell(s, id);
        const loc = B.locate(s, id);
        const empty = b && !b.leafTop && !b.leafBottom && B.isEmptyBranchCell(s, id);
        const sc = (empty ? 50 : 0) + (loc ? loc.row : 0) + r();
        if (sc > bestScore) {
          best = id;
          bestScore = sc;
        }
      }
      return best;
    },
    turn(s) {
      for (const k of ['beaver', 'beetle', 'fungus', 'leafBeetle', 'vole']) { const d = driveList(s).find((x) => x.type === k && s.force > x.cost); if (d) s = applyAction(s, { type: 'drive', id: d.id }); }
      const hold = holdSet(s);
      for (let guard = 0; guard < 20; guard++) {
        const playable = s.hand
          .map((c) => ({ c, type: s.cards[c].type, ts: botTargets(s, c) }))
          .filter((x) => x.ts.length && !hold.has(x.type) && sapOk(s, x.type));
        if (!playable.length) break;
        playable.sort((a, b) => PRIORITY.indexOf(a.type) - PRIORITY.indexOf(b.type));
        const { c, type, ts } = playable[0];
        let best = ts[0];
        let bestScore = -Infinity;
        for (const t of ts) {
          const sc = scoreTarget(s, type, t) + r() * 0.5;
          if (sc > bestScore) {
            best = t;
            bestScore = sc;
          }
        }
        s = applyAction(s, { type: 'play', card: c, target: best });
      }
      if (s.phase === 'over') return s;
      while (s.hand.length > (s.cfg.handMax || HAND_MAX)) s = applyAction(s, { type: 'discard', card: worst(s, s.hand) });
      return s;
    },
  };
}

export function playGame(createGame, seed, bot) {
  let s = createGame(seed, { noLog: true });
  let actions = 0;
  while (s.phase !== 'over') {
    if (s.phase === 'player') {
      s = bot.turn(s);
      s = applyAction(s, { type: 'end' });
    } else if (s.phase === 'choice') {
      s = applyAction(s, { type: 'choose', target: bot.choose(s, s.pending.options) });
    }
    if (++actions > 500) throw new Error('game stuck, seed ' + seed);
  }
  return s;
}

// опыт 15-го круга: разумный игрок оставляет сока на рост ствола в следующем ходу
function sapOk(s, type) {
  const SP = s.cfg.sap;
  if (!SP) return true;
  const income = SP.base + Math.floor(SP.perLeaf * B.allLeaves(s).length) + Math.floor((SP.perBranch || 0) * B.allBranchCells(s).length);
  const reserve = Math.max(0, SP.grow - income);
  return s.sap - cardPrice(s, type) >= reserve;
}
