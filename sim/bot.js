// Боты для headless-симулятора. Бот видит только публичное API движка.

import { applyAction, legalTargets } from '../src/engine/engine.js';
import { HAND_MAX } from '../src/engine/cards.js';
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
        const playable = s.hand.filter((c) => legalTargets(s, c).length);
        if (!playable.length || r() < 0.1) break;
        const card = playable[Math.floor(r() * playable.length)];
        const ts = legalTargets(s, card);
        s = applyAction(s, { type: 'play', card, target: ts[Math.floor(r() * ts.length)] });
      }
      while (s.hand.length > HAND_MAX) s = applyAction(s, { type: 'discard', card: s.hand[0] });
      return s;
    },
  };
}

// Бот с простыми эвристиками: защищает низ ствола, строит полные ветки снизу,
// кладёт листья, держит кусты и ульи против бобра.
const PRIORITY = ['bark', 'branch', 'grass', 'bush', 'leaf', 'flower', 'bee', 'hive', 'nest', 'bird', 'woodpecker', 'squirrel'];

function scoreTarget(s, type, t) {
  const loc = B.locate(s, t.cell === 'bush' || t.cell === 'root' ? t.cell : t.cell);
  const row = loc ? loc.row : 0;
  switch (type) {
    case 'bark':
    case 'branch': {
      // ниже — лучше; продолжать ветку лучше, чем начинать новую
      const tc = B.trunkCell(s, t.cell);
      const ext = tc && tc[t.side] && tc[t.side].length ? 5 : 0;
      return 100 - row * 3 + ext;
    }
    case 'leaf':
      return 100 - row + (t.slot === 'leafBottom' ? 1 : 0);
    case 'flower':
      return t.cell === 'bush' ? 120 : 100 - row;
    default:
      return 100 - row;
  }
}

export function greedyBot(seed) {
  const r = botRng(seed);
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
      for (let guard = 0; guard < 20; guard++) {
        const playable = s.hand
          .map((c) => ({ c, type: s.cards[c].type, ts: legalTargets(s, c) }))
          .filter((x) => x.ts.length);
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
      while (s.hand.length > HAND_MAX) s = applyAction(s, { type: 'discard', card: s.hand[0] });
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
