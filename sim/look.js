// «Думающий» игрок для опытов 14-го круга: перед каждым ходом карты проигрывает ход до конца
// (и ещё H-1 ходов простым игроком) и выбирает лучший вариант. Так он «видит» вредителей и погоду на H ходов.
import { applyAction, legalTargets, driveList } from '../src/engine/engine.js';
import { HAND_MAX } from '../src/engine/cards.js';
import * as B from '../src/engine/board.js';
import { greedyBot } from './bot.js';

const PESTS = ['snake', 'cuckoo', 'beaver', 'beetle', 'caterpillarGreen', 'caterpillarBlack', 'bear', 'eagle', 'moose', 'wolf', 'vole', 'crow', 'leafBeetle', 'fungus', 'chick', 'crowChick', 'eagleChick'];

export const W0 = { trunk: 40, low: 0, bark: 6, hollow: 2, cell: 5, full: 0, leaf: 2, force: 16, flood: 20, boss: -30, hand: 1.5, sap: 4,
  beaver: -12, beetle: -12, fungus: -12, vole: -12, leafBeetle: -12, pest: -12, bird: 0, woodpecker: 0, squirrel: 0, owl: 0, nest: 0, nestBird: 0, flower: 0, flowerBee: 0, hive: 0, bush: 0, bushBee: 0, hedgehog: 0, anthill: 0, worm: 0, grass: 0 };
const ONE = ['beaver', 'beetle', 'fungus', 'vole', 'leafBeetle', 'bird', 'woodpecker', 'squirrel', 'owl', 'flower', 'hive', 'bush', 'hedgehog', 'anthill', 'worm', 'grass'];
const OTHER = ['snake', 'cuckoo', 'caterpillarGreen', 'caterpillarBlack', 'bear', 'eagle', 'moose', 'wolf', 'crow', 'chick', 'crowChick', 'eagleChick'];
function evalW(s, w0) {
  const w = { ...W0, ...w0 }; const n = {}; const es = Object.values(s.ents); for (const e of es) n[e.type] = (n[e.type] || 0) + 1;
  let v = s.trunk.length * w.trunk + Math.min(s.trunk.length, 4) * w.low;
  for (const t of s.trunk) { if (t.bark) v += w.bark; if (t.hollow) v += w.hollow; if (t.L.length >= 3) v += w.full; if (t.R.length >= 3) v += w.full; }
  const cells = B.allBranchCells(s); v += cells.length * w.cell; for (const b of cells) v += ((b.leafTop ? 1 : 0) + (b.leafBottom ? 1 : 0)) * w.leaf;
  for (const k of ONE) if (n[k]) v += n[k] * w[k]; for (const k of OTHER) if (n[k]) v += n[k] * w.pest;
  if (n.nest) v += n.nest * w.nest + Math.min(n.nest, n.bird || 0) * w.nestBird;
  if (n.bee) v += (n.flower ? w.flowerBee : 0) + (n.bush ? w.bushBee : 0);
  v += Math.min(s.force || 0, s.cfg.force?.cap || 5) * w.force + (s.boss ? w.boss : 0) + (s.flood ? w.flood : 0) + s.hand.length * w.hand + s.sap * w.sap;
  return v;
}
export function evalState(s) {
  if (s.phase === 'over') return s.result === 'win' ? 1e6 - s.turn * 100 : -1e6 + s.trunk.length * 1000 + s.turn * 100;
  if (s.cfg.ev) return evalW(s, s.cfg.ev);
  let v = s.trunk.length * 40;
  for (const t of s.trunk) { if (t.bark) v += 6; if (t.hollow) v += 2; }
  const cells = B.allBranchCells(s);
  v += cells.length * 5;
  for (const b of cells) v += (b.leafTop ? 2 : 0) + (b.leafBottom ? 2 : 0);
  v -= B.entsOfType(s, ...PESTS).length * 12;
  if (s.cfg.force) v += Math.min(s.force || 0, 5) * 16;
  if (s.boss) v -= 30;
  if (s.flood) v += 20;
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

// закрытые карты прогноза игрок не знает: в расчёте подменяем их случайными из колоды
const G = { eagle: 1, crow: 1, cuckoo: 1, caterpillarGreen: 1, caterpillarBlack: 1, leafBeetle: 1, hurricane: 1, snake: 2, vole: 2, beetle: 2, fungus: 2 };
const grp = (x) => G[x] || 3;
// день прихода супер-дебафа игроку тоже неизвестен: знает только срок «с … по …»
const SPAN = { beavers: 3, bear: 4, crows: 4 };
function blindBoss(s, fut) {
  if (!s.bossPlan) return s;
  let x = (fut ^ 0x2545f491) >>> 0 || 11; const P = { ...s.bossPlan }; const A = { beavers: 4, bear: 11, crows: 18, ...(s.cfg.bossAt || {}) };
  for (const k in P) { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; if (!P[k] || P[k] <= A[k] - 1 || s.turn > A[k] + SPAN[k] - 1) continue; const lo = Math.max(A[k], s.turn); P[k] = lo + (x % (A[k] + SPAN[k] - lo)); }
  return { ...s, bossPlan: P };
}
function blind(s, fut) {
  s = blindBoss(s, fut);
  if (!s.cfg.fcHide || !s.fc?.debuffs?.length) return s;
  const seen = new Set(s.fc.seen || []);
  const hid = s.fc.debuffs.filter((c) => !seen.has(c));
  if (!hid.length) return s;
  let x = (fut ^ 0x5bd1e995) >>> 0 || 7; const rn = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
  const pool = [...s.decks.debuff, ...hid]; const types = new Set(); const out = [];
  for (const c of s.fc.debuffs) if (seen.has(c)) types.add(s.cards[c].type);
  for (const c of s.fc.debuffs) {
    if (seen.has(c)) { out.push(c); continue; }
    let k = 0; for (let g = 0; g < 60; g++) { k = Math.floor(rn() * pool.length); const ty = s.cards[pool[k]].type; if ((!s.cfg.fcHide.kind || grp(ty) === grp(s.cards[c].type)) && !types.has(ty) && !Object.values(s.ents).some((e) => e.type === ty)) break; }
    types.add(s.cards[pool[k]].type); out.push(pool.splice(k, 1)[0]);
  }
  return { ...s, fc: { ...s.fc, debuffs: out }, decks: { ...s.decks, debuff: pool } };
}
export function lookBot(seed, H = 1) {
  const helper = greedyBot(seed);
  // честная игра: будущее (раздача, погода, случайные шаги) игроку неизвестно — в расчёте подменяем зерно случая,
  // одно на всё решение, чтобы варианты сравнивались на одинаковом «будущем»
  let x = (seed * 2654435761) >>> 0 || 1;
  const rnd = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x | 0; };
  let fut = 0;
  const value = (s) => { // при закрытых картах — среднее по нескольким возможным раскладам
    const K = s.cfg.fcHide ? (s.cfg.avg || 1) : 1; let v = 0;
    for (let k = 0; k < K; k++) { const f = (fut + k * 40503) | 0; v += evalState(finishTurns(blind({ ...s, rng: f }, f), H, helper)); }
    return v / K;
  };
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
            const s2 = applyAction(s.cfg.fcHide ? { ...blind(s, fut), rng: fut } : s, { type: 'play', card: c, target: t });
            const v = s2.phase === 'over' ? evalState(s2) : value(s2);
            if (all) all.push(v);
            if (v > bestV) { bestV = v; best = { c, t }; }
          }
        }
        for (const d of driveList(s)) {
          const v = value(applyAction(s.cfg.fcHide ? { ...blind(s, fut), rng: fut } : s, { type: 'drive', id: d.id })); if (v > bestV) { bestV = v; best = { drive: d.id }; }
        }
        if (all) {
          stats.turns++; stats.moves += all.length;
          if (all.length > 1) { all.sort((a, b) => b - a); const g = Math.min(400, all[0] - all[1]); stats.gap += g; stats.gapN++; if (g < 20) stats.close++; }
        }
        if (!best) break;
        if (best.drive) { s = applyAction(s, { type: 'drive', id: best.drive }); continue; }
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
