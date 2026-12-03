// Headless-симулятор баланса.
// node sim/simulate.js [N=2000] [bot=greedy|random] [seedPrefix=sim]
// Выдаёт процент побед, средний ход победы, частоту срабатывания каждой карты и событий.

import { createGame } from '../src/engine/engine.js';
import { greedyBot, randomBot, playGame } from './bot.js';

const N = Number(process.argv[2] || 2000);
const botName = process.argv[3] || 'greedy';
const prefix = process.argv[4] || 'sim';

const played = {};
const drawn = {};
const events = {};
let wins = 0;
let winTurnSum = 0;
const winTurns = {};
let trunkAtLoss = 0;
const t0 = Date.now();

for (let i = 0; i < N; i++) {
  const bot = botName === 'random' ? randomBot(i + 1) : greedyBot(i + 1);
  const s = playGame(createGame, `${prefix}-${i}`, bot);
  if (s.result === 'win') {
    wins++;
    winTurnSum += s.turn;
    winTurns[s.turn] = (winTurns[s.turn] || 0) + 1;
  } else {
    trunkAtLoss += s.trunk.length;
  }
  for (const [k, v] of Object.entries(s.stats.played)) played[k] = (played[k] || 0) + v;
  for (const [k, v] of Object.entries(s.stats.drawn)) drawn[k] = (drawn[k] || 0) + v;
  for (const [k, v] of Object.entries(s.stats.events)) events[k] = (events[k] || 0) + v;
}

const per = (v) => (v / N).toFixed(2);
const out = {
  games: N,
  bot: botName,
  winRate: `${((wins / N) * 100).toFixed(1)}%`,
  avgWinTurn: wins ? (winTurnSum / wins).toFixed(1) : '-',
  avgTrunkOnLoss: N - wins ? (trunkAtLoss / (N - wins)).toFixed(1) : '-',
  winTurns,
  playedPerGame: Object.fromEntries(Object.entries(played).sort().map(([k, v]) => [k, per(v)])),
  drawnPerGame: Object.fromEntries(Object.entries(drawn).sort().map(([k, v]) => [k, per(v)])),
  eventsPerGame: Object.fromEntries(Object.entries(events).sort().map(([k, v]) => [k, per(v)])),
  ms: Date.now() - t0,
};
if (process.argv.includes('--json')) console.log(JSON.stringify(out, null, 2));
else {
  console.log(`Партий: ${N}, бот: ${botName}, время: ${out.ms} мс`);
  console.log(`Победы: ${out.winRate}, средний ход победы: ${out.avgWinTurn}, ствол при поражении: ${out.avgTrunkOnLoss}`);
  console.log('Ход победы → партий:', JSON.stringify(winTurns));
  console.log('Сыграно карт за партию:', JSON.stringify(out.playedPerGame));
  console.log('Вытянуто за партию:', JSON.stringify(out.drawnPerGame));
  console.log('События за партию:', JSON.stringify(out.eventsPerGame));
}
