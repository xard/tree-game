// tree-v35 (решение владельца 26.12.2026): капли силы, закрытые карты, супер-дебафы, высота 12.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, forcePrice, goalHeight, driveList, dropsComing } from '../src/engine/engine.js';
import { RULES } from '../src/engine/rules.js';
import { buildLog } from '../src/ui/log.js';
import { STRINGS, eventText } from '../src/i18n.js';
import { greedyBot } from '../sim/bot.js';
import { blank, addBranch, ent, nextDraw, endTurn, events } from './helpers.js';

const CFG = createGame('cfg', { cfg: RULES }).cfg;
const field = (o) => {
  const s = blank(o);
  s.cfg = structuredClone(CFG);
  s.cfg.bosses = [];
  s.force = 4;
  s.sap = 10;
  s.linkBase = 0;
  return s;
};
const boss = (s, type, o = {}) => (s.boss = { type, acts: 0, dam: 0, n: 1, fed: 0, pond: 0, ...o });
const ev = (s, t) => s.log.filter((e) => e.type === t);

test('v35: победа на 12 клетках, цена роста 0/1/2 капли', () => {
  const s = field();
  assert.equal(goalHeight(s), 12);
  assert.deepEqual([0, 1, 2, 3, 9, 10, 11].map((h) => forcePrice(s, h)), [0, 0, 0, 1, 1, 1, 2]);
});

test('v35: рост берёт каплю, без силы ствол не растёт', () => {
  for (const [force, h] of [[1, 5], [0, 4]]) {
    const s = field({ trunk: 4 });
    s.force = force;
    nextDraw(s, 'trunk');
    const n = endTurn(s);
    assert.equal(n.trunk.length, h);
    assert.equal(n.force, 0);
    assert.equal(ev(n, 'noForce').length, force ? 0 : 1);
  }
});

test('v35: вторая встреча за ход даёт две капли, больше 8 не копится', () => {
  const s = field();
  s.stats.events.pollinate = 1;
  assert.equal(dropsComing(s).drops, 1);
  s.stats.events.pollinate = 3;
  assert.equal(dropsComing(s).drops, 5);
  const n = endTurn(s);
  assert.equal(n.force, 8);
  assert.equal(ev(n, 'force')[0].over, 1);
});

test('v35: прогнать вредителя — 1 капля, супер-дебаф — 2; без силы нельзя', () => {
  let s = field();
  const e = ent(s, 'beaver', s.trunk[0].id);
  boss(s, 'bear');
  s = applyAction(s, { type: 'drive', id: e.id });
  assert.equal(s.force, 3);
  assert.ok(!s.ents[e.id]);
  s = applyAction(s, { type: 'drive', id: 'boss' });
  assert.equal(s.force, 1);
  assert.equal(s.boss, null);
  s = field();
  s.force = 0;
  ent(s, 'beaver', s.trunk[0].id);
  assert.equal(driveList(s).length, 0);
});

test('v35: только что пришедший вредитель рост не держит, на следующий ход — держит', () => {
  for (const [born, h] of [[5, 4], [4, 3]]) {
    const s = field({ turn: 5 });
    ent(s, 'vole', 'root', { born });
    nextDraw(s, 'trunk');
    assert.equal(endTurn(s).trunk.length, h);
  }
});

test('v35: куст с ульем прогоняет бобров, обычный куст отвлекает', () => {
  let s = field();
  boss(s, 'beavers');
  ent(s, 'bush', 'root', { hive: true });
  s = endTurn(s);
  assert.equal(s.boss, null);
  assert.equal(ev(s, 'bossScared')[0].why, 'hive');
  s = field();
  boss(s, 'beavers');
  ent(s, 'bush', 'root');
  s = endTurn(s);
  assert.equal(s.boss.dam, 0);
  assert.equal(ev(s, 'bossDistracted').length, 1);
});

test('v35: три бревна — плотина и пруд на 4 хода, потом бобры уходят', () => {
  let s = field({ trunk: 6 });
  addBranch(s, 1, 'L', 3);
  addBranch(s, 2, 'R', 3);
  boss(s, 'beavers');
  for (let k = 0; k < 3; k++) s = endTurn(s);
  assert.equal(ev(s, 'bossWood').length, 3);
  assert.equal(ev(s, 'damBuilt').length, 1);
  assert.ok(s.flood);
  const h = s.trunk.length;
  for (let k = 0; k < 4; k++) s = endTurn(s);
  assert.equal(s.trunk.length, h);
  assert.equal(s.boss, null);
  assert.ok(!s.flood);
});

test('v35: медведь-хозяин после двух угощений уходит', () => {
  let s = field();
  boss(s, 'bear');
  s.groundEggs = 2;
  s = endTurn(endTurn(s));
  assert.equal(s.boss, null);
  assert.equal(ev(s, 'bossFull').length, 1);
});

test('v35: сова разгоняет стаю ворон', () => {
  let s = field();
  s.trunk[1].hollow = { nuts: 0 };
  ent(s, 'owl', s.trunk[1].id);
  boss(s, 'crows', { n: 3 });
  s = endTurn(s);
  assert.equal(s.boss, null);
  assert.equal(ev(s, 'bossScared')[0].why, 'owl');
});

test('v35: стая ворон уносит яйцо, потом орехи, гнездо и лист', () => {
  let s = field();
  const [c] = addBranch(s, 1, 'L', 2);
  c.leafTop = 'leaf';
  s.groundEggs = 1;
  ent(s, 'nutsFallen', 'root', { n: 1 });
  boss(s, 'crows', { n: 3 });
  s = endTurn(s);
  assert.deepEqual(ev(s, 'crowsTake').map((e) => e.obj), ['egg', 'nutsFallen', 'leaf']);
});

test('v35: партии целиком — у каждого события есть текст на двух языках, журнал без дыр', () => {
  const seen = new Set();
  const silent = new Map();
  for (let g = 0; g < 24; g++) {
    let s = createGame(`v35-${g}`, { cfg: RULES });
    const bot = greedyBot(`v${g}`);
    while (s.phase !== 'over') {
      if (s.phase !== 'player') { s = applyAction(s, { type: 'choose', target: bot.choose(s, s.pending.options) }); continue; }
      const d = driveList(s);
      if (d.length && g % 3 === 0) s = applyAction(s, { type: 'drive', id: d[d.length - 1].id });
      s = applyAction(bot.turn(s), { type: 'end' });
    }
    for (const lang of ['ru', 'en']) {
      for (const e of s.log) {
        seen.add(e.type);
        const t = eventText(lang, e);
        if (t === null) silent.set(e.type, 1);
        else {
          assert.doesNotMatch(t, /undefined|\{|\}|null|NaN/, `${lang} ${JSON.stringify(e)}: ${t}`);
          if (lang === 'ru') assert.doesNotMatch(t.replace(/[^a-z]/gi, ''), /[a-z]/i, `${e.type}: ${t}`);
        }
      }
      for (const t of buildLog(s, lang)) for (const x of t.secs) for (const l of x.lines) assert.doesNotMatch(l.text, /undefined|\{|\}/, l.text);
    }
  }
  for (const k of ['force', 'reveal', 'driven', 'noForce', 'bossCome', 'bossWood', 'bossDone']) assert.ok(seen.has(k), k);
  // молчат только служебные записи
  assert.deepEqual([...silent.keys()].filter((k) => !['removed', 'branchPlaced', 'gain'].includes(k) && !STRINGS.ru.ev[k]).sort().filter((k) => /boss|dam|pond|crows|force|flood|reveal|driven/i.test(k)), []);
});

test('v35: тексты нового есть в обоих языках', () => {
  const keys = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? keys(v, `${p}${k}.`) : [`${p}${k}`])).sort();
  const skip = /^(iconWords|weatherDesc|ev\.appleEaten:)/;
  const a = keys(STRINGS.ru).filter((k) => !skip.test(k));
  const b = new Set(keys(STRINGS.en));
  assert.deepEqual(a.filter((k) => !b.has(k)), []);
});
