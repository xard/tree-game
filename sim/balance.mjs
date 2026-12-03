// Опыт по балансу (Q-37): сетка вариантов × три способа игры.
// node sim/balance.mjs [N=300]
import { createGame, applyAction } from '../src/engine/engine.js';
import { greedyBot, randomBot } from './bot.js';

const N = Number(process.argv[2] || 300);
const idleBot = () => ({
  turn(s) { while (s.hand.length > 4) s = applyAction(s, { type: 'discard', card: s.hand[0] }); return s; },
  choose: (s, o) => o[0],
});
const BOTS = { idle: idleBot, random: randomBot, greedy: greedyBot };
const GROWTH = { none: [], pest: ['pest'], 'pest+fire': ['pest', 'fire'], 'pest+fire+winter': ['pest', 'fire', 'winter'] };
const DEBUFFS = { '1-1-1-1': [1, 1, 1, 1], '1-1-2-2': [1, 1, 2, 2], '1-2-2-2': [1, 2, 2, 2], '2-2-2-2': [2, 2, 2, 2] };

function play(seed, bot, cfg) {
  let s = createGame(seed, { noLog: true, cfg });
  for (let g = 0; s.phase !== 'over'; g++) {
    if (g > 500) throw new Error('stuck ' + seed);
    if (s.phase === 'player') s = applyAction(bot.turn(s), { type: 'end' });
    else s = applyAction(s, { type: 'choose', target: bot.choose(s, s.pending.options) });
  }
  return s;
}

const rows = [];
for (const [gName, growthBlock] of Object.entries(GROWTH)) {
  for (const [dName, debuffs] of Object.entries(DEBUFFS)) {
    const row = { growth: gName, debuffs: dName };
    for (const [bName, mk] of Object.entries(BOTS)) {
      let w = 0, wt = 0, noTrunk = 0;
      for (let i = 0; i < N; i++) {
        const s = play(`bal-${i}`, mk(i + 1), { growthBlock, debuffs });
        if (s.result === 'win') { w++; wt += s.turn; } else if (s.reason === 'noTrunk') noTrunk++;
      }
      row[bName] = Math.round((w / N) * 100);
      row[bName + 'Turn'] = w ? +(wt / w).toFixed(1) : null;
      row[bName + 'NoTrunk'] = Math.round((noTrunk / N) * 100);
    }
    rows.push(row);
    console.error(JSON.stringify(row));
  }
}
console.log(JSON.stringify(rows));
