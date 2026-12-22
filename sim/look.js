// «Думающий» игрок для опытов 14-го круга: перед каждым ходом карты проигрывает ход до конца
// (и ещё H-1 ходов простым игроком) и выбирает лучший вариант. Так он «видит» вредителей и погоду на H ходов.
import { applyAction, legalTargets } from '../src/engine/engine.js';
import { HAND_MAX } from '../src/engine/cards.js';
import * as B from '../src/engine/board.js';
import { greedyBot } from './bot.js';

const PESTS = ['snake', 'cuckoo', 'beaver', 'beetle', 'caterpillarGreen', 'caterpillarBlack', 'bear', 'eagle', 'moose', 'wolf', 'vole', 'crow', 'leafBeetle', 'fungus', 'chick', 'crowChick', 'eagleChick'];

export function evalState(s) {
  if (s.phase === 'over') return s.result === 'win' ? 1e6 - s.turn * 100 : -1e6 + s.trunk.length * 1000 + s.turn * 100;
  let v = s.trunk.length * 40;
  for (const t of s.trunk) { if (t.bark) v += 6; if (t.hollow) v += 2; }
  const cells = B.allBranchCells(s);
  v += cells.length * 5;
  for (const b of cells) v += (b.leafTop ? 2 : 0) + (b.leafBottom ? 2 : 0);
  v -= B.entsOfType(s, ...PESTS).length * 12;
  v += s.hand.length * 1.5;
  if (s.cfg.sap) v += s.sap * (s.cfg.sap.evalSap ?? 4);
  return v;
}

function finishTurns(s, H, helper) {
  // завершить текущий ход и сыграть ещё H-1 ходов простым игроком
  let guard = 0;
  while (s.hand.length > (s.cfg.handMax || HAND_MAX)) {
    const dead = s.hand.find((c) => !legalTargets(s, c).length);
    s = applyAction(s, { type: 'discard', card: dead || s.hand[0] });
  }
  s = applyAction(s, { type: 'end' });
  let left = H - 1;
  while (s.phase !== 'over' && guard++ < 50) {
    if (s.phase === 'choice') { s = applyAction(s, { type: 'choose', target: helper.choose(s, s.pending.options) }); continue; }
    if (left <= 0) break;
    if (s.mustReturn) { const dead = s.hand.find((c) => !legalTargets(s, c).length); s = applyAction(s, { type: 'return', card: dead || s.hand[0] }); }
    s = helper.turn(s);
    if (s.phase === 'over') break;
    s = applyAction(s, { type: 'end' });
    left--;
  }
  return s;
}

export function lookBot(seed, H = 1) {
  const helper = greedyBot(seed);
  // честная игра: будущее (раздача, погода, случайные шаги) игроку неизвестно — в расчёте подменяем зерно случая,
  // одно на всё решение, чтобы варианты сравнивались на одинаковом «будущем»
  let x = (seed * 2654435761) >>> 0 || 1;
  const rnd = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x | 0; };
  let fut = 0;
  const value = (s) => evalState(finishTurns({ ...s, rng: fut }, H, helper));
  const stats = { turns: 0, moves: 0, gap: 0, gapN: 0, close: 0 };
  return {
    stats,
    name: 'look' + H,
    choose: (s, o) => helper.choose(s, o),
    turn(s) {
      if (s.mustReturn) {
        let pick = s.hand[0]; let bv = -Infinity; const seen = new Set();
        for (const c of s.hand) { const ty = s.cards[c].type; if (seen.has(ty)) continue; seen.add(ty);
          const v = value(applyAction(s, { type: 'return', card: c })); if (v > bv) { bv = v; pick = c; } }
        s = applyAction(s, { type: 'return', card: pick });
      }
      fut = rnd();
      for (let guard = 0; guard < 12; guard++) {
        let best = null;
        let bestV = value(s); // ничего больше не класть
        const all = guard === 0 ? [bestV] : null;
        const seen = new Set();
        for (const c of s.hand) {
          const type = s.cards[c].type;
          if (seen.has(type)) continue; // одинаковые карты — один раз
          seen.add(type);
          for (const t of legalTargets(s, c)) {
            const s2 = applyAction(s, { type: 'play', card: c, target: t });
            const v = s2.phase === 'over' ? evalState(s2) : value(s2);
            if (all) all.push(v);
            if (v > bestV) { bestV = v; best = { c, t }; }
          }
        }
        // «обмен» (опыт): пары карт, которым некуда лечь, или одинаковые; смотрим все 3 предложенные
        if (s.cfg.swap && s.swapTurn !== s.turn) {
          const dead = s.hand.filter((c) => !legalTargets(s, c).length);
          const pairs = [];
          for (let i = 0; i < s.hand.length; i++) for (let j = i + 1; j < s.hand.length; j++) {
            const a = s.hand[i], b = s.hand[j];
            if ((dead.includes(a) && dead.includes(b)) || s.cards[a].type === s.cards[b].type) pairs.push([a, b]);
          }
          for (const pr of pairs.slice(0, 6)) for (let pick = 0; pick < 3; pick++) {
            let s2; try { s2 = applyAction(s, { type: 'swap', cards: pr, pick }); } catch { continue; }
            const v = value(s2); if (v > bestV) { bestV = v; best = { swap: pr, pick }; }
          }
        }
        if (all) {
          stats.turns++; stats.moves += all.length;
          if (all.length > 1) { all.sort((a, b) => b - a); const g = Math.min(400, all[0] - all[1]); stats.gap += g; stats.gapN++; if (g < 20) stats.close++; }
        }
        if (!best) break;
        if (best.swap) { s = applyAction(s, { type: 'swap', cards: best.swap, pick: best.pick }); continue; }
        s = applyAction(s, { type: 'play', card: best.c, target: best.t });
        if (s.phase === 'over') return s;
      }
      while (s.hand.length > (s.cfg.handMax || HAND_MAX)) {
        // сбросить карту, без которой оценка падает меньше всего
        let pick = s.hand[0];
        let bestV = -Infinity;
        for (const c of s.hand) {
          const v = value(applyAction(s, { type: 'discard', card: c }));
          if (v > bestV) { bestV = v; pick = c; }
        }
        s = applyAction(s, { type: 'discard', card: pick });
      }
      return s;
    },
  };
}
