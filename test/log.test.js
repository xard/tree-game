// Журнал событий: части хода, места, сводки «кто ушёл», слияние повторов (решение 03.12.2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLog } from '../src/ui/log.js';
import { blank, addBranch, ent, nextDraw, endTurn, row, events } from './helpers.js';
import { createGame, applyAction } from '../src/engine/engine.js';
import { greedyBot } from '../sim/bot.js';

const lines = (s, turn, ph) =>
  buildLog(s, 'ru', 40)
    .find((t) => t.turn === turn)
    .secs.filter((x) => x.ph === ph)
    .flatMap((x) => x.lines);

test('журнал: весенний гром перечисляет, кто ушёл с дерева', () => {
  let s = blank({ turn: 4 });
  const [b] = addBranch(s, 1, 'L', 2);
  ent(s, 'bird', b.id);
  const [f1, f2] = addBranch(s, 2, 'R', 2);
  const fl1 = ent(s, 'flower', f1.id);
  const fl2 = ent(s, 'flower', f2.id);
  ent(s, 'bee', f1.id, { in: fl1.id, born: s.turn });
  ent(s, 'bee', f2.id, { in: fl2.id, born: s.turn });
  nextDraw(s, 'lightning');
  s = endTurn(s);
  const w = lines(s, 4, 'weather').map((l) => l.text);
  assert.ok(w.some((t) => t.startsWith('Погода: Молния, весна')), w.join('\n'));
  assert.ok(w.includes('Гром — ушли с дерева: Птица, 2 пчелы'), w.join('\n'));
});

test('журнал: гром без существ — «никого не задело»', () => {
  let s = blank({ turn: 4 });
  nextDraw(s, 'lightning');
  s = endTurn(s);
  assert.ok(lines(s, 4, 'weather').some((l) => l.text === 'На дереве никого не задело'));
});

test('журнал: змея кусает двух короедов — одна строка «×2», место указано', () => {
  let s = blank({ turn: 10 });
  s.moveBonus = -1; // снег: голодные короеды в этот ход не грызут
  ent(s, 'beetle', row(s, 1).id, { hungry: true });
  ent(s, 'beetle', row(s, 1).id, { hungry: true });
  nextDraw(s, 'snake');
  s = endTurn(s);
  const bites = lines(s, 10, 'debuff').filter((l) => l.text === 'Змея укусила: Короед');
  assert.equal(bites.length, 1);
  assert.equal(bites[0].n, 2);
  assert.deepEqual(bites[0].where, ['клетка ствола 1']);
  assert.equal(bites[0].tone, 'good');
});

test('журнал: дебаф говорит, куда сел и что будет делать', () => {
  let s = blank({ turn: 10 });
  const [b] = addBranch(s, 2, 'R', 1);
  b.leafTop = 'x0';
  nextDraw(s, 'caterpillarGreen');
  s = endTurn(s);
  const d = lines(s, 10, 'debuff');
  assert.equal(d[0].text, 'Дебаф: Зелёная гусеница');
  assert.deepEqual(d[0].where, ['правая ветка у клетки 2']);
  assert.match(d[1].text, /Съест лист/);
  assert.match(d[1].text, /продолжить нельзя/);
  assert.doesNotMatch(d[1].text, /ствол не растёт/); // 8-й круг: гусеница рост не держит
});

test('журнал: «ствол не вырос» называет вредителя, его дело и место', () => {
  let s = blank({ turn: 10 });
  s.decks.trunk = [];
  ent(s, 'beaver', row(s, 1).id);
  s = endTurn(s);
  const g = lines(s, 11, 'grow');
  assert.equal(g[0].text, 'Ствол не вырос — мешает вредитель:');
  assert.equal(g[1].text, 'Бобр — грызёт ствол снизу');
  assert.deepEqual(g[1].where, ['клетка ствола 1']);
});

test('журнал: сгоревшие клетки веток записаны с местом — для меток на поле', () => {
  let s = blank({ turn: 12 });
  addBranch(s, 2, 'L', 2);
  nextDraw(s, 'wildfire');
  s = endTurn(s);
  const lost = events(s, 'branchCellLost');
  assert.equal(lost.length, 2);
  assert.deepEqual(lost.map((e) => e.pos), [
    { kind: 'branch', row: 2, side: 'L', k: 1 },
    { kind: 'branch', row: 2, side: 'L', k: 0 },
  ]);
  assert.ok(lost.every((e) => e.ph === 'weather' && e.cause === 'fire'));
});

test('журнал: бобр сгрыз клетку ствола — «вместе с клеткой ствола пропали» и причина', () => {
  let s = blank({ turn: 10 });
  ent(s, 'beaver', row(s, 1).id);
  ent(s, 'beaver', row(s, 1).id);
  ent(s, 'beaver', row(s, 1).id);
  ent(s, 'beetle', row(s, 1).id);
  s = endTurn(s);
  const c = lines(s, 10, 'creatures').map((l) => l.text);
  assert.ok(c.some((t) => /^Потеряна клетка ствола \(бобр\)/.test(t)), c.join('\n'));
  assert.ok(c.some((t) => t.startsWith('Вместе с клеткой ствола пропали: ')), c.join('\n'));
  assert.ok(!c.some((t) => t.includes('по вине бобра')), c.join('\n'));
});

test('журнал: три бобра на одной клетке — «3 бобра — грызут ствол снизу»', () => {
  let s = blank({ turn: 10 });
  s.decks.trunk = [];
  s.moveBonus = -1;
  for (let i = 0; i < 3; i++) ent(s, 'beaver', row(s, 1).id);
  s = endTurn(s);
  const g = lines(s, 11, 'grow').map((l) => l.text);
  assert.ok(g.includes('3 бобра — грызут ствол снизу'), g.join('\n'));
});

test('журнал 8-го круга: полёвка держит рост, итог хода считает ствол и пришедших', () => {
  let s = blank({ turn: 10 });
  ent(s, 'vole', 'root', { born: 9 });
  nextDraw(s, 'moose');
  s = endTurn(s);
  const g = lines(s, 11, 'grow');
  // tree-v29: трутовик тоже держит рост — здесь лось, чтобы проверить строку полёвки
  assert.match(g[0].text, /у корня полёвка грызёт корни/);
  assert.deepEqual(g[0].icons, ['vole']);
  const t10 = buildLog(s, 'ru', 40).find((t) => t.turn === 10);
  assert.match(t10.sum.text, /^Ствол 3 из 10, без изменений/);
  assert.match(t10.sum.text, /пришли: лось/);
});

test('журнал 8-го круга: «уже на дереве» объясняет замену карты', () => {
  let s = blank({ turn: 10 });
  ent(s, 'vole', 'root');
  nextDraw(s, 'fungus');
  nextDraw(s, 'vole');
  s = endTurn(s);
  const d = lines(s, 10, 'debuff').map((l) => l.text);
  assert.ok(d.some((t) => t.startsWith('Уже на дереве: полёвка — второй такой не приходит')), d.join('\n'));
});

test('журнал (tree-v34): кто бы ни ушёл с дерева — он назван в журнале этого хода; видны все ходы', () => {
  for (let g = 0; g < 12; g++) {
    let s = createGame(`log-left-${g}`, { cfg: { debuffs: [5, 5, 6, 6], beeBush: true } });
    const bot = greedyBot(`l${g}`);
    while (s.phase !== 'over') {
      s = s.phase === 'player' ? applyAction(bot.turn(s), { type: 'end' }) : applyAction(s, { type: 'choose', target: bot.choose(s, s.pending.options) });
    }
    const lg = buildLog(s, 'ru');
    assert.equal(lg[0].turn, 1);
    const stem = { moose: 'лос', beaver: 'боб', snake: 'зме', cuckoo: 'кукуш' };
    for (const e of s.log.filter((x) => x.type === 'removed' && stem[x.what])) {
      const txt = lg.find((t) => t.turn === e.turn).secs.filter((x) => x.ph === (e.ph || 'grow')).flatMap((x) => x.lines.filter((l) => !l.head && !l.note).map((l) => l.text)).join('\n').toLowerCase();
      assert.ok(txt.includes(stem[e.what]), `ход ${e.turn}: ${e.what} (${e.cause}) не назван\n${txt}`);
    }
  }
});
