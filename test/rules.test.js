// Тесты на правила разделов 1, 5–9 и решения раздела 11.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyAction, legalTargets, noTargetReason, setTracer } from '../src/engine/engine.js';
import * as B from '../src/engine/board.js';
import { greedyBot } from '../sim/bot.js';
import { seasonOf } from '../src/engine/cards.js';
import {
  blank, card, addBranch, ent, hand, play, nextDraw, endTurn, ofType, events, row,
} from './helpers.js';

const noDebuff = (s) => {
  s.decks.debuff = [];
  s.discard.debuff = [];
  return s;
};
const types = (s) => s.hand.map((c) => s.cards[c].type).sort();

// ---------------------------------------------------------------- раздел 1

test('B1: листья не занимают слот объекта — после двух листьев можно положить гнездо', () => {
  let s = blank();
  const [b] = addBranch(s, 1, 'L', 1);
  s = play(s, 'leaf', { cell: b.id, slot: 'leafTop' });
  s = play(s, 'leaf', { cell: b.id, slot: 'leafBottom' });
  for (const t of ['nest', 'flower', 'bird']) {
    const id = hand(s, t);
    assert.ok(legalTargets(s, id).some((x) => x.cell === b.id), t);
  }
});

test('B2: в логе нет предупреждений о будущих действиях вредителей', () => {
  let s = createGame('b2');
  const bot = greedyBot(1);
  const seen = new Set();
  while (s.phase !== 'over') {
    if (s.phase === 'player') s = endTurn(bot.turn(s));
    else s = applyAction(s, { type: 'choose', target: s.pending.options[0] });
  }
  for (const e of s.log) seen.add(e.type);
  for (const t of seen) assert.doesNotMatch(t, /warn|will|next|forecast/i);
});

test('B3 (tree-v32): орёл бобра не уносит — забирает птицу, иначе занимает гнездо или сторожит', () => {
  let s = blank();
  row(s, 1).bark = card(s, 'bark');
  ent(s, 'beaver', row(s, 1).id);
  nextDraw(s, 'eagle');
  s = endTurn(s);
  assert.equal(ofType(s, 'beaver').length, 1);
  assert.equal(events(s, 'eagleTakes').length, 0);
});

// ---------------------------------------------------------------- раздел 2, 5

test('ход: рост ствола и раздача 1 ветка + 2 бафа (Q-1)', () => {
  const s = createGame('deal');
  assert.equal(s.trunk.length, 1);
  assert.equal(s.hand.length, 3);
  assert.equal(s.hand.filter((c) => s.cards[c].type === 'branch').length, 1);
});

test('ход: нельзя закончить с рукой больше 5 карт, сброс — в отбой', () => {
  let s = blank();
  for (let i = 0; i < 6; i++) hand(s, 'nest');
  assert.throws(() => endTurn(s), /hand over limit/);
  s = applyAction(s, { type: 'discard', card: s.hand[0] });
  assert.equal(s.discard.sink.length, 1);
  assert.doesNotThrow(() => endTurn(s));
});

test('победа сразу при 10-й клетке ствола', () => {
  let s = blank({ trunk: 9 });
  nextDraw(s, 'trunk');
  s = endTurn(s);
  assert.equal(s.result, 'win');
});

test('поражение после 32-го хода', () => {
  let s = blank({ trunk: 2, turn: 32 });
  s = endTurn(s);
  assert.equal(s.result, 'lose');
});

test('поражение, если от ствола не осталось ни одной клетки (решение 03.12, вместо Q-34)', () => {
  let s = blank({ trunk: 1, turn: 6 });
  ent(s, 'beaver', s.trunk[0].id);
  s = endTurn(s);
  assert.equal(s.trunk.length, 0);
  assert.equal(s.phase, 'over');
  assert.equal(s.result, 'lose');
  assert.equal(s.reason, 'noTrunk');
});

test('поражение по времени помечено отдельно от потери ствола', () => {
  let s = blank({ trunk: 2, turn: 32 });
  s = endTurn(s);
  assert.equal(s.reason, 'time');
});

test('детерминизм: тот же seed и действия → то же состояние', () => {
  const run = () => {
    let s = createGame('same-seed');
    const bot = greedyBot(7);
    while (s.phase !== 'over') {
      if (s.phase === 'player') s = endTurn(bot.turn(s));
      else s = applyAction(s, { type: 'choose', target: bot.choose(s, s.pending.options) });
    }
    return JSON.stringify(s);
  };
  assert.equal(run(), run());
});

test('Q-38: пустая колода замешивается из своего отбоя', () => {
  let s = blank();
  s.discard.buff.push(card(s, 'nest', 'buff'));
  s = endTurn(s);
  assert.deepEqual(types(s), ['nest']);
});

// ---------------------------------------------------------------- раздел 3

test('ветка: до 3 клеток, одна на сторону (Q-6), максимум 7 веток', () => {
  const s = blank({ trunk: 4 });
  addBranch(s, 1, 'L', 3);
  let ts = legalTargets(s, hand(s, 'branch'));
  assert.ok(!ts.some((t) => t.cell === row(s, 1).id && t.side === 'L'));
  assert.ok(ts.some((t) => t.cell === row(s, 1).id && t.side === 'R'));
  addBranch(s, 1, 'R', 1);
  addBranch(s, 2, 'L', 1);
  addBranch(s, 2, 'R', 1);
  addBranch(s, 3, 'L', 1);
  addBranch(s, 3, 'R', 1);
  addBranch(s, 4, 'L', 1); // 7 веток
  ts = legalTargets(s, s.hand[0]);
  assert.ok(!ts.some((t) => t.cell === row(s, 4).id && t.side === 'R'), 'восьмую ветку начать нельзя');
  assert.ok(ts.some((t) => t.cell === row(s, 4).id && t.side === 'L'), 'продолжать можно');
});

test('Q-9а: на клетке ветки одно — на цветок не сажается птица и не кладётся гнездо', () => {
  const s = blank();
  const [b] = addBranch(s, 1, 'L', 1);
  ent(s, 'flower', b.id);
  assert.ok(!legalTargets(s, hand(s, 'bird')).some((t) => t.cell === b.id));
  assert.ok(!legalTargets(s, hand(s, 'nest')).some((t) => t.cell === b.id));
});

test('Q-10: ближайшая клетка — ниже, затем левее', () => {
  const s = blank({ trunk: 3 });
  const [l] = addBranch(s, 2, 'L', 1);
  const [r] = addBranch(s, 2, 'R', 1);
  assert.equal(B.nearest(s, row(s, 2).id, [r.id, l.id]), l.id);
  assert.equal(B.nearest(s, row(s, 1).id, [row(s, 3).id, l.id]), l.id);
});

// ---------------------------------------------------------------- раздел 6: бафы

test('птица: на следующий ход гнездо на её клетке (Q-7)', () => {
  let s = blank();
  const [b] = addBranch(s, 1, 'L', 1);
  s = play(s, 'bird', { cell: b.id });
  s = endTurn(s);
  assert.equal(ofType(s, 'nest').length, 0, 'в тот же ход гнезда нет');
  s = endTurn(s);
  const [nest] = ofType(s, 'nest');
  assert.equal(nest.at, b.id);
  assert.equal(ofType(s, 'bird')[0].in, nest.id);
});

test('птица сразу съедает гусеницу и вьёт гнездо', () => {
  let s = blank();
  const [b0, b1] = addBranch(s, 1, 'L', 2);
  b1.leafBottom = card(s, 'leaf');
  ent(s, 'caterpillarGreen', b1.id, { slot: 'leafBottom' });
  s = play(s, 'bird', { cell: b0.id });
  assert.equal(ofType(s, 'caterpillarGreen').length, 0);
  const bird = ofType(s, 'bird')[0];
  assert.equal(bird.at, b1.id);
  assert.equal(s.ents[bird.in].type, 'nest');
});

test('гнездо (10-й круг): пустое гнездо само птицу не даёт', () => {
  let s = blank();
  const [b] = addBranch(s, 1, 'L', 1);
  ent(s, 'nest', b.id);
  for (let i = 0; i < 3; i++) s = endTurn(s);
  assert.equal(ofType(s, 'egg').length, 0);
  assert.equal(ofType(s, 'bird').length, 0);
});

test('дятел (21.12.2026): без короедов сразу делает дупло на верхней клетке и улетает', () => {
  let s = blank({ trunk: 3 });
  s = play(s, 'woodpecker', { cell: row(s, 3).id });
  assert.ok(row(s, 3).hollow);
  assert.equal(ofType(s, 'woodpecker').length, 0);
  assert.equal(events(s, 'woodpeckerLeaves').length, 1);
});

test('дятел (21.12.2026): верх уже с дуплом — делает дупло ниже; дупла везде — просто улетает', () => {
  let s = blank({ trunk: 3 });
  row(s, 3).hollow = { nuts: 0 };
  s = play(s, 'woodpecker', { cell: row(s, 3).id });
  assert.ok(row(s, 2).hollow);
  assert.equal(row(s, 1).hollow, null);
  let w = blank({ trunk: 2 });
  for (const k of [1, 2]) row(w, k).hollow = { nuts: 0 };
  w = play(w, 'woodpecker', { cell: row(w, 2).id });
  assert.equal(events(w, 'hollowMade').length, 0);
  assert.equal(ofType(w, 'woodpecker').length, 0);
});

test('дятел (21.12.2026): съедает одного ближайшего короеда без дупла и улетает', () => {
  let s = blank({ trunk: 3, turn: 10 });
  ent(s, 'beetle', row(s, 1).id);
  ent(s, 'fungus', row(s, 2).id);
  s = play(s, 'woodpecker', { cell: row(s, 3).id });
  assert.equal(events(s, 'woodpeckerEats').length, 1);
  assert.equal(ofType(s, 'beetle').length + ofType(s, 'fungus').length, 1);
  assert.equal(events(s, 'hollowMade').length, 0);
  assert.equal(ofType(s, 'woodpecker').length, 0);
});

test('цветок — только на клетку ветки, на куст нельзя (решение 03.12)', () => {
  let s = blank();
  ent(s, 'bush', 'root');
  addBranch(s, 1, 'L', 1);
  const ts = legalTargets(s, hand(s, 'flower'));
  assert.ok(ts.length > 0);
  assert.ok(ts.every((t) => t.cell !== 'bush' && t.cell !== 'root'));
});

test('пчела на цветке (tree-v29): на следующий ход яблоко, ещё через ход оно падает к корню и гниёт через 2 хода', () => {
  let s = blank();
  const [b] = addBranch(s, 1, 'L', 1);
  const fl = ent(s, 'flower', b.id);
  s = play(s, 'bee', { cell: b.id, obj: fl.id });
  s = endTurn(s);
  assert.equal(ofType(s, 'bee').length, 1, 'в свой ход пчела только садится');
  s = endTurn(s);
  assert.equal(ofType(s, 'bee').length, 0);
  assert.equal(s.ents[fl.id], undefined, 'цветка нет');
  assert.equal(ofType(s, 'apple')[0].at, b.id, 'яблоко на месте цветка');
  assert.equal(ofType(s, 'hive').length, 0);
  s = endTurn(s);
  assert.equal(ofType(s, 'apple').length, 0, 'яблоко упало');
  assert.equal(ofType(s, 'applesFallen')[0].t.length, 1, 'у корня одно яблоко');
  s = endTurn(s);
  assert.equal(ofType(s, 'applesFallen').length, 1, 'ещё лежит');
  s = endTurn(s);
  assert.equal(ofType(s, 'applesFallen').length, 0, 'сгнило через 2 хода');
  assert.equal(events(s, 'applesRot').length, 1);
});

test('пчела в дупле (tree-v29): на следующий ход улей; в дупло с ульем никто не садится; бобра улей не гонит', () => {
  let s = blank();
  row(s, 2).hollow = { nuts: 0 };
  assert.ok(legalTargets(s, hand(s, 'bee')).some((x) => x.cell === row(s, 2).id && !x.obj), 'пчелу можно в дупло');
  s.hand = [];
  s = play(s, 'bee', { cell: row(s, 2).id });
  s = endTurn(s);
  s = endTurn(s);
  const [h] = ofType(s, 'hive');
  assert.ok(h && h.at === row(s, 2).id && h.slot === 'hollow', 'улей в дупле');
  for (const t of ['squirrel', 'owl', 'cuckoo', 'bee']) {
    const id = hand(s, t);
    assert.ok(!legalTargets(s, id).some((x) => x.cell === row(s, 2).id), t);
    s.hand = s.hand.filter((x) => x !== id);
  }
  ent(s, 'beaver', row(s, 1).id);
  s = endTurn(s);
  assert.equal(events(s, 'beaverScared').length, 0, 'бобра не прогоняет');
});

test('кора принимает укус бобра вместо клетки', () => {
  let s = blank();
  row(s, 1).bark = card(s, 'bark');
  ent(s, 'beaver', row(s, 1).id);
  s = endTurn(s);
  assert.equal(row(s, 1).bark, null);
  assert.equal(s.trunk.length, 3);
});

test('куст: бобр ест его 2 хода, потом ствол; ствол проседает (Q-4а)', () => {
  let s = blank();
  ent(s, 'bush', 'root');
  ent(s, 'beaver', row(s, 1).id);
  const [marker] = addBranch(s, 2, 'L', 1);
  s = endTurn(s);
  assert.equal(ofType(s, 'bush')[0].eaten, 1);
  s = endTurn(s);
  assert.equal(ofType(s, 'bush').length, 0);
  assert.equal(s.trunk.length, 3);
  s = endTurn(s);
  assert.equal(s.trunk.length, 2);
  assert.equal(row(s, 1).L[0].id, marker.id, 'ветка второго ряда опустилась в первый');
  assert.equal(ofType(s, 'beaver')[0].at, row(s, 1).id);
});

test('трава → куст на следующий ход; если куст есть — ждёт (Q-18)', () => {
  let s = blank();
  s = play(s, 'grass', { cell: 'root' });
  s = endTurn(s);
  assert.equal(ofType(s, 'bush').length, 0);
  s = endTurn(s);
  assert.equal(ofType(s, 'bush').length, 1);
  assert.equal(ofType(s, 'grass').length, 0);
  ent(s, 'grass', 'root');
  s = endTurn(s);
  assert.equal(ofType(s, 'grass').length, 1);
});

test('белка (10-й круг): каждый ход роняет орех к корню; из ореха куст, орехи копятся', () => {
  let s = blank();
  row(s, 2).hollow = { nuts: 0 };
  s = play(s, 'squirrel', { cell: row(s, 2).id });
  s = endTurn(s);
  assert.equal(row(s, 2).hollow.nuts, 0);
  assert.equal(ofType(s, 'nutsFallen')[0].n, 1);
  s = endTurn(s);
  assert.equal(ofType(s, 'bush').length, 1, 'из ореха вырос куст');
  assert.equal(ofType(s, 'nutsFallen')[0].n, 1, 'новый орех упал');
  s = endTurn(s);
  assert.equal(ofType(s, 'nutsFallen')[0].n, 2, 'куст есть — орехи копятся');
});

test('ураган (10-й круг) уносит все орехи', () => {
  let s = blank();
  row(s, 2).hollow = { nuts: 1 };
  ent(s, 'nutsFallen', 'root', { n: 3 });
  ent(s, 'bush', 'root');
  nextDraw(s, 'hurricane');
  s = endTurn(s);
  assert.equal(ofType(s, 'nutsFallen').length, 0);
  assert.equal(row(s, 2).hollow.nuts, 0);
  assert.equal(events(s, 'nutsBlown')[0].n, 4);
});

test('упавшие орехи бобра не гонят (tree-v32), куст всё равно дают (Q-28)', () => {
  let s = blank();
  row(s, 1).bark = card(s, 'bark');
  row(s, 2).hollow = { nuts: 1 };
  const [b] = addBranch(s, 2, 'L', 1);
  b.leafTop = card(s, 'leaf');
  b.leafBottom = card(s, 'leaf');
  ent(s, 'squirrel', row(s, 2).id, { slot: 'hollow' });
  ent(s, 'beaver', row(s, 1).id);
  s = endTurn(s);
  assert.equal(ofType(s, 'beaver').length, 1);
  assert.equal(events(s, 'beaverScared').length, 0);
  assert.equal(ofType(s, 'nutsFallen').length, 1);
});

// ---------------------------------------------------------------- раздел 7: дебафы

test('змея ползёт по клетке за ход к существу и кусает его', () => {
  let s = blank({ trunk: 4 });
  row(s, 3).hollow = { nuts: 0 };
  ent(s, 'snake', row(s, 1).id, { dir: 'up' });
  ent(s, 'squirrel', row(s, 3).id, { slot: 'hollow' });
  s = endTurn(s);
  assert.equal(ofType(s, 'snake')[0].at, row(s, 2).id);
  s = endTurn(s);
  assert.equal(ofType(s, 'squirrel').length, 0);
  assert.equal(ofType(s, 'snake')[0].at, row(s, 3).id);
});

test('змея съедает яйцо и сытая уходит с дерева (7-й круг)', () => {
  let s = blank();
  const [b] = addBranch(s, 2, 'L', 1);
  const nest = ent(s, 'nest', b.id, { laid: true });
  ent(s, 'egg', b.id, { in: nest.id, born: 999 });
  ent(s, 'egg', b.id, { in: nest.id, born: 999 });
  ent(s, 'snake', row(s, 2).id, { dir: 'up' });
  s = endTurn(s);
  assert.equal(ofType(s, 'egg').length, 1, 'съела одно яйцо');
  assert.equal(ofType(s, 'snake').length, 0, 'и ушла');
  assert.equal(events(s, 'snakeFed').length, 1);
});

test('змея съедает птенца кукушки и уходит; ежа не кусает', () => {
  let s = blank();
  ent(s, 'hedgehog', 'root', { born: 999 });
  const [b] = addBranch(s, 1, 'R', 1);
  ent(s, 'chick', b.id, { born: 999 });
  ent(s, 'snake', row(s, 1).id, { dir: 'up' });
  s = endTurn(s);
  s = endTurn(s);
  assert.equal(ofType(s, 'chick').length, 0);
  assert.equal(ofType(s, 'snake').length, 0);
  assert.equal(ofType(s, 'hedgehog').length, 1, 'ежа не тронула');
});

test('ёж при появлении: змею на ветке нижней клетки съедает, змею у ствола прогоняет', () => {
  let s = blank({ trunk: 3 });
  const [b] = addBranch(s, 1, 'L', 1);
  ent(s, 'snake', b.id, { dir: 'up' });
  ent(s, 'snake', row(s, 1).id, { dir: 'up' });
  ent(s, 'snake', row(s, 3).id, { dir: 'up' });
  s = play(s, 'hedgehog', { cell: 'root' });
  assert.equal(ofType(s, 'snake').length, 1, 'осталась только змея наверху');
  assert.equal(ofType(s, 'snake')[0].at, row(s, 3).id);
  assert.equal(events(s, 'hedgehogEats').filter((e) => e.what === 'snake').length, 1);
  assert.equal(events(s, 'hedgehogChases').length, 1);
});

test('горящая нижняя клетка: ни коры, ни ветки, ни белки в её дупло (7-й круг)', () => {
  const s = blank({ trunk: 2 });
  row(s, 1).hollow = { nuts: 0 };
  row(s, 2).hollow = { nuts: 0 };
  s.fx.wildfire = true;
  for (const type of ['bark', 'branch', 'squirrel']) {
    const c = hand(s, type);
    const cells = legalTargets(s, c).map((t) => t.cell);
    assert.ok(!cells.includes(row(s, 1).id), type);
    assert.ok(cells.includes(row(s, 2).id), type + ' — вторая клетка доступна');
  }
  const t = blank({ trunk: 1 });
  t.fx.wildfire = true;
  assert.equal(noTargetReason(t, hand(t, 'bark')), 'fire');
});

test('змея убивает медведя, а бобров не трогает (решение 08.12.2026 вместо Q-24)', () => {
  let s = blank();
  row(s, 1).bark = card(s, 'bark');
  ent(s, 'bear', row(s, 2).id);
  ent(s, 'snake', row(s, 1).id, { dir: 'up' });
  s = endTurn(s);
  s = endTurn(s);
  assert.equal(ofType(s, 'bear').length, 0);
  let t = blank();
  t.moveBonus = -1; // снег: бобр в этот ход не грызёт
  ent(t, 'beaver', row(t, 1).id);
  nextDraw(t, 'snake');
  t = endTurn(t);
  assert.equal(ofType(t, 'beaver').length, 1);
  assert.equal(events(t, 'snakeBites').length, 0);
});

test('кукушка: пустое гнездо → красное яйцо → кукушонок → чужое яйцо → кукушка', () => {
  let s = blank();
  const [b0, , b2] = addBranch(s, 1, 'L', 3);
  const nA = ent(s, 'nest', b0.id);
  const nB = ent(s, 'nest', b2.id);
  ent(s, 'crowEgg', b2.id, { in: nB.id, born: 999 });
  nextDraw(s, 'cuckoo');
  s = noDebuff(endTurn(s));
  const cu = ofType(s, 'cuckoo')[0];
  assert.equal(cu.in, nA.id, 'пустое гнездо');
  s = noDebuff(endTurn(s));
  assert.equal(ofType(s, 'cuckoo').length, 0, 'улетела');
  assert.equal(ofType(s, 'redEgg')[0].in, nA.id);
  s = noDebuff(endTurn(s));
  assert.equal(ofType(s, 'chick')[0].in, nA.id);
  s = noDebuff(endTurn(s));
  assert.equal(ofType(s, 'chick')[0].in, nB.id, 'заменил чужое яйцо');
  assert.equal(ofType(s, 'crowEgg').length, 0);
  s = noDebuff(endTurn(s));
  assert.equal(ofType(s, 'cuckoo')[0].in, nB.id, 'вырос в кукушку');
  s = noDebuff(endTurn(s));
  assert.equal(ofType(s, 'redEgg').length, 1, 'новый цикл');
});

test('кукушка: нет гнезда — занимает свободное дупло, белку не трогает (18.12.2026); нет дупла — улетает, орехи не ест (tree-v32)', () => {
  let s = blank();
  row(s, 1).hollow = { nuts: 0 };
  row(s, 2).hollow = { nuts: 0 };
  ent(s, 'squirrel', row(s, 2).id, { slot: 'hollow' });
  nextDraw(s, 'cuckoo');
  s = noDebuff(endTurn(s));
  assert.equal(ofType(s, 'squirrel').length, 1, 'белка осталась');
  assert.equal(events(s, 'squirrelRepelled').length, 0);
  const cu = ofType(s, 'cuckoo')[0];
  assert.deepEqual([cu.at, cu.slot], [row(s, 1).id, 'hollow'], 'села в свободное дупло');
  s = noDebuff(endTurn(s));
  assert.equal(ofType(s, 'cuckoo').length, 1, 'сидит, пока не прогонят');
  assert.equal(ofType(s, 'squirrel').length, 1);
  // единственное дупло занято белкой — кукушка в него не садится и орех не ест (tree-v32)
  let u = blank();
  row(u, 3).hollow = { nuts: 0 };
  ent(u, 'squirrel', row(u, 3).id, { slot: 'hollow' });
  ent(u, 'nutsFallen', 'root', { n: 2 });
  ent(u, 'bush', 'root');
  nextDraw(u, 'cuckoo');
  u = noDebuff(endTurn(u));
  assert.equal(ofType(u, 'squirrel').length, 1, 'белка осталась');
  assert.equal(ofType(u, 'cuckoo').length, 0);
  assert.equal(events(u, 'cuckooEatsNut').length, 0);
  assert.ok(ofType(u, 'nutsFallen')[0].n >= 2, 'орехи целы');
  // в гнезде кукушка тоже белку не трогает
  let w = blank();
  const [b] = addBranch(w, 1, 'L', 1);
  ent(w, 'nest', b.id, { laid: true });
  row(w, 2).hollow = { nuts: 0 };
  ent(w, 'squirrel', row(w, 2).id, { slot: 'hollow' });
  nextDraw(w, 'cuckoo');
  w = noDebuff(endTurn(w));
  assert.equal(events(w, 'cuckooTakesNest').length, 1);
  assert.equal(ofType(w, 'squirrel').length, 1, 'белка осталась');
});

test('кукушка не садится в гнездо с птицей (Q-25)', () => {
  let s = blank();
  const [b] = addBranch(s, 1, 'L', 1);
  const n = ent(s, 'nest', b.id, { laid: true });
  ent(s, 'bird', b.id, { in: n.id });
  nextDraw(s, 'cuckoo');
  s = endTurn(s);
  assert.equal(ofType(s, 'cuckoo').length, 0);
  assert.equal(events(s, 'debuffBack')[0].why, 'noNest');
});

test('бобр: полные ветки принимают укус — сначала левая, потом правая (Q-5)', () => {
  let s = blank();
  addBranch(s, 1, 'L', 3);
  addBranch(s, 1, 'R', 3);
  ent(s, 'beaver', row(s, 1).id);
  s = endTurn(s);
  assert.equal(row(s, 1).L.length, 0);
  assert.equal(row(s, 1).R.length, 3);
  s = endTurn(s);
  assert.equal(row(s, 1).R.length, 0);
  assert.equal(s.trunk.length, 3);
  s = endTurn(s);
  assert.equal(s.trunk.length, 2);
});

test('короед: верхняя кора, съедает по одной вниз, потом уходит', () => {
  let s = blank({ trunk: 4 });
  row(s, 4).bark = card(s, 'bark');
  row(s, 2).bark = card(s, 'bark');
  nextDraw(s, 'beetle');
  s = noDebuff(endTurn(s));
  assert.equal(ofType(s, 'beetle')[0].at, row(s, 4).id);
  s = noDebuff(endTurn(s));
  assert.equal(row(s, 4).bark, null);
  assert.equal(ofType(s, 'beetle')[0].at, row(s, 2).id);
  s = noDebuff(endTurn(s));
  assert.equal(row(s, 2).bark, null);
  assert.equal(ofType(s, 'beetle').length, 0);
});

test('голодный короед (Q-37): без коры садится на низ ствола и на следующий ход грызёт нижнюю клетку', () => {
  let s = blank({ trunk: 3, turn: 5 });
  nextDraw(s, 'beetle');
  s = endTurn(s);
  const [b] = ofType(s, 'beetle');
  assert.ok(b && b.hungry);
  assert.equal(b.at, row(s, 1).id);
  assert.equal(s.trunk.length, 3);
  s = endTurn(s);
  assert.equal(s.trunk.length, 2);
  assert.equal(ofType(s, 'beetle').length, 0);
  // короед не пропадает вместе со сгрызенной клеткой, а уходит в колоду (как и сама клетка ствола)
  assert.equal(s.decks.sink.length, 2);
  assert.equal(events(s, 'hungryDone').length, 1);
});

test('дятел (решение 03.12.2026): сразу съедает короеда, как только его положили', () => {
  let s = blank({ trunk: 3, turn: 10 });
  row(s, 2).bark = card(s, 'bark');
  ent(s, 'beetle', row(s, 2).id);
  s = play(s, 'woodpecker', { cell: row(s, 3).id });
  assert.equal(ofType(s, 'beetle').length, 0);
  assert.equal(events(s, 'woodpeckerEats').length, 1);
  assert.notEqual(row(s, 2).bark, null, 'кора цела');
  assert.equal(ofType(s, 'woodpecker').length, 0, 'улетел');
});

test('подсказка: почему карту некуда положить', () => {
  let s = blank({ trunk: 2, turn: 20 });
  s.fx.smoke = true;
  const sq = hand(s, 'squirrel');
  assert.equal(noTargetReason(s, sq), 'smoke');
  s.fx.smoke = false;
  assert.equal(noTargetReason(s, sq), 'noHollow');
  const bee = hand(s, 'bee');
  assert.equal(noTargetReason(s, bee), 'noFlower', 'ни цветка, ни дупла');
  row(s, 1).hollow = { nuts: 0 };
  ent(s, 'squirrel', row(s, 1).id, { slot: 'hollow' });
  assert.equal(noTargetReason(s, sq), 'hollowsBusy');
  const [b] = addBranch(s, 1, 'L', 1);
  const f = ent(s, 'flower', b.id);
  ent(s, 'caterpillarBlack', b.id, { in: f.id });
  assert.equal(noTargetReason(s, bee), 'flowersBusy');
  ent(s, 'eagle', row(s, 2).id);
  assert.equal(noTargetReason(s, hand(s, 'woodpecker')), 'eagleWoodpecker');
});

test('голодный короед: кора на нижней клетке принимает укус', () => {
  let s = blank({ trunk: 3, turn: 5 });
  nextDraw(s, 'beetle');
  s = endTurn(s);
  row(s, 1).bark = card(s, 'bark');
  s = endTurn(s);
  assert.equal(s.trunk.length, 3);
  assert.equal(row(s, 1).bark, null);
  assert.equal(events(s, 'barkShield').length, 1);
});



test('гусеница без еды (18.12.2026): висит на ветке → кокон → зелёная бабочка +1 свет, чёрная −1 (tree-v29)', () => {
  for (const [type, d] of [['caterpillarGreen', 1], ['caterpillarBlack', -1]]) {
    let s = blank({ trunk: 3, turn: 5 });
    s.cfg.sap = { start: 0, base: 0, perLeaf: 0, grow: 99, cap: 10, price: {} }; // ствол не растёт — свет не тратится
    s.sap = 3;
    const cells = [...addBranch(s, 1, 'L', 2), ...addBranch(s, 2, 'R', 1)];
    nextDraw(s, type);
    s = endTurn(s);
    const [c] = ofType(s, type);
    assert.ok(c && c.hang != null && !c.cocoon, 'подвесилась');
    assert.ok(cells.some((x) => x.id === c.at), 'на клетке ветки');
    s = endTurn(s);
    const [c2] = ofType(s, type);
    assert.ok(c2 && c2.cocoon, 'стала коконом');
    const sap0 = s.sap;
    s = endTurn(s);
    assert.equal(ofType(s, type).length, 0, 'бабочка улетела');
    assert.equal(s.sap, sap0 + d, type);
    if (d < 0) assert.equal(events(s, 'dark').at(-1).cause, 'butterflyBlack');
    assert.equal(s.trunk.length, 3, 'ствол цел');
  }
});

test('гусеница: нет ни еды, ни омелы, ни веток — возвращается в колоду, ствол цел', () => {
  let s = blank({ trunk: 3, turn: 5 });
  nextDraw(s, 'caterpillarGreen');
  s = endTurn(s);
  assert.equal(ofType(s, 'caterpillarGreen').length, 0);
  assert.equal(s.trunk.length, 3);
});

test('тихое начало (Q-37, с 03.12.2026 — 2 хода): на 1–2 ходу дебафа нет, пожар возвращается в колоду', () => {
  let s = blank({ trunk: 2, turn: 2 });
  nextDraw(s, 'beaver');
  nextDraw(s, 'wildfire');
  s = endTurn(s);
  assert.equal(events(s, 'debuff').length, 0);
  assert.equal(s.fx.wildfire, false);
  // 14-й круг: бобр не пришёл на 2-м ходу и в начале 3-го вытянут в прогноз вредителей
  assert.equal(s.decks.debuff.length, 0);
  assert.deepEqual(s.fc.debuffs.map((c) => s.cards[c].type), ['beaver']);
  // 3-й ход уже не тихий: пожар пришёл в прогноз этого хода
  assert.equal(s.cards[s.fc.weather].type, 'wildfire');
  s = endTurn(s);
  assert.equal(events(s, 'debuff').length, 1);
  assert.equal(s.fx.wildfire, true);
});

test('дебафы (17.12.2026): 4-4-5-5 (tree-v33): весной и летом по 4, осенью и зимой по 5, вытягиваются в начале хода', () => {
  const kinds = ['cuckoo', 'beetle', 'crow', 'vole', 'mistletoe', 'fungus'];
  for (const turn of [5, 10, 18, 28]) {
    let s = blank({ trunk: 5, turn: turn - 1 });
    s = noDebuff(s);
    s.fc.debuffs = [];
    for (const k of kinds) s.decks.debuff.push(card(s, k, 'sink'));
    s = endTurn(s);
    const n = turn <= 16 ? 5 : 6;
    assert.equal(s.fc.debuffs.length, n, `ход ${turn}: в прогнозе ${n}`);
    assert.equal(new Set(s.fc.debuffs.map((c) => s.cards[c].type)).size, n, 'без повторов');
    assert.equal(s.decks.debuff.length, 6 - n, 'остальные остались в колоде');
    const shown = s.fc.debuffs.slice();
    s = endTurn(s);
    assert.deepEqual(events(s, 'debuff').slice(-n).map((e) => e.what), shown.map((c) => s.cards[c].type), 'пришли те, что были в прогнозе');
  }
});

test('зелёная гусеница (10-й круг): съедает лист и на следующий ход уходит — бабочки нет', () => {
  let s = blank();
  const [b0, b1] = addBranch(s, 1, 'L', 2);
  b0.leafBottom = card(s, 'leaf');
  b1.leafTop = card(s, 'leaf');
  nextDraw(s, 'caterpillarGreen');
  s = noDebuff(endTurn(s));
  let c = ofType(s, 'caterpillarGreen')[0];
  assert.deepEqual([c.at, c.slot], [b0.id, 'leafBottom'], 'нижний лист');
  s = noDebuff(endTurn(s));
  c = ofType(s, 'caterpillarGreen')[0];
  assert.equal(B.branchCell(s, b0.id).leafBottom, null, 'лист съеден');
  assert.equal(c.at, b1.id, 'пересела на ближайший лист');
  s = noDebuff(endTurn(s));
  assert.equal(ofType(s, 'caterpillarGreen').length, 0, 'ушла');
  assert.equal(events(s, 'caterpillarLeaves').length, 1);
  assert.ok(B.branchCell(s, b1.id).leafTop, 'второй лист цел');
});

test('чёрная гусеница садится на цветок и съедает его', () => {
  let s = blank();
  const [b] = addBranch(s, 1, 'L', 1);
  ent(s, 'flower', b.id);
  nextDraw(s, 'caterpillarBlack');
  s = noDebuff(endTurn(s));
  assert.ok(ofType(s, 'caterpillarBlack')[0].in);
  s = noDebuff(endTurn(s));
  assert.equal(ofType(s, 'flower').length, 0);
});

test('медведь идёт к улью в дупле, ворошит его — клетки ствола нет, пчёлы прогоняют всех, кроме насекомых и змеи (tree-v29)', () => {
  let s = blank({ trunk: 4 });
  row(s, 3).hollow = { nuts: 0 };
  ent(s, 'hive', row(s, 3).id, { slot: 'hollow' });
  ent(s, 'bear', row(s, 2).id); // медведь уже под ульем и ходит первым
  const [b] = addBranch(s, 4, 'L', 1);
  ent(s, 'owl', b.id);
  ent(s, 'snake', row(s, 4).id);
  ent(s, 'beetle', row(s, 1).id);
  s = noDebuff(endTurn(s));
  assert.equal(events(s, 'bearHive').length, 1);
  assert.equal(ofType(s, 'hive').length, 0);
  assert.equal(ofType(s, 'bear').length, 0, 'медведь тоже убежал');
  assert.equal(ofType(s, 'owl').length, 0, 'сову пчёлы прогнали');
  assert.equal(ofType(s, 'snake').length, 1, 'змея осталась');
  const [sc] = events(s, 'beesScare');
  assert.ok(sc && sc.what.includes('owl') && !sc.what.includes('beetle') && !sc.what.includes('snake'), 'насекомых и змею пчёлы не гонят');
  assert.equal(s.trunk.length, 3, 'клетка ствола с ульем ушла');
});

test('яблоки у корня (tree-v29): медведь, лось и полёвка съедают яблоко вместо вреда и уходят', () => {
  for (const type of ['bear', 'moose', 'vole']) {
    let s = blank({ trunk: 3 });
    row(s, 1).bark = card(s, 'bark');
    ent(s, 'applesFallen', 'root', { t: [s.turn] });
    nextDraw(s, type);
    s = endTurn(s);
    assert.equal(ofType(s, type).length, 0, type + ' ушёл');
    assert.equal(ofType(s, 'applesFallen').length, 0, type + ' съел яблоко');
    assert.equal(events(s, 'appleEaten')[0].what, type);
    assert.ok(row(s, 1).bark, 'кора цела');
    assert.equal(s.trunk.length, 3);
  }
});

test('ворона уносит яблоко с ветки вместо ветки (tree-v29); ветер уносит яблоки у корня', () => {
  let s = blank({ trunk: 3 });
  const br = addBranch(s, 2, 'R', 2);
  ent(s, 'apple', br[1].id, { born: s.turn }); // созрело в этот ход — ещё висит
  nextDraw(s, 'crow');
  s = endTurn(s);
  assert.equal(ofType(s, 'apple').length, 0);
  assert.equal(events(s, 'crowTakesApple').length, 1);
  assert.equal(s.trunk[1].R.length, 2, 'ветка цела');
  let t = blank({ turn: 20 });
  ent(t, 'applesFallen', 'root', { t: [t.turn, t.turn] });
  nextDraw(t, 'wind');
  t = endTurn(t);
  assert.equal(ofType(t, 'applesFallen').length, 0);
  assert.equal(events(t, 'applesBlown')[0].n, 2);
});

test('медведь без улья идёт до верха и уходит (Q-19)', () => {
  let s = blank({ trunk: 2 });
  ent(s, 'bear', row(s, 1).id);
  s = endTurn(s);
  assert.equal(ofType(s, 'bear')[0].at, row(s, 2).id);
  s = endTurn(s);
  assert.equal(ofType(s, 'bear').length, 0);
});

test('орёл: змея важнее бобра (Q-27)', () => {
  let s = blank();
  row(s, 1).bark = card(s, 'bark');
  ent(s, 'beaver', row(s, 1).id);
  ent(s, 'snake', row(s, 3).id, { dir: 'down', skip: true });
  nextDraw(s, 'eagle');
  s = endTurn(s);
  assert.equal(ofType(s, 'snake').length, 0);
  assert.equal(ofType(s, 'beaver').length, 1);
});

test('орёл забирает самую верхнюю птицу', () => {
  let s = blank();
  const [lo] = addBranch(s, 1, 'L', 1);
  const [hi] = addBranch(s, 3, 'R', 1);
  ent(s, 'bird', lo.id);
  const top = ent(s, 'bird', hi.id);
  nextDraw(s, 'eagle');
  s = endTurn(s);
  assert.equal(s.ents[top.id], undefined);
  assert.equal(ofType(s, 'bird').length, 1);
});

test('орёл без целей сторожит верх 2 хода: птиц не посадить, змеи и бобры уходят', () => {
  let s = blank();
  addBranch(s, 1, 'L', 1);
  nextDraw(s, 'eagle');
  s = noDebuff(endTurn(s));
  assert.ok(ofType(s, 'eagle')[0].guard);
  assert.equal(legalTargets(s, hand(s, 'bird')).length, 0);
  nextDraw(s, 'snake');
  s = noDebuff(endTurn(s));
  assert.equal(ofType(s, 'snake').length, 0);
  s = noDebuff(endTurn(s));
  assert.equal(ofType(s, 'eagle').length, 0);
});

test('орёл-сторож сидит на верхушке: ствол вырос — орёл пересел выше (18.12.2026)', () => {
  let s = blank();
  addBranch(s, 1, 'L', 1);
  nextDraw(s, 'eagle');
  s = noDebuff(endTurn(s));
  const eg = ofType(s, 'eagle')[0];
  assert.ok(eg.guard);
  assert.equal(eg.at, s.trunk[s.trunk.length - 1].id);
  const n = s.trunk.length;
  for (let k = 0; k < 4; k++) s.decks.trunk.push(card(s, 'trunk', 'trunk'));
  addBranch(s, 1, 'R', 3); addBranch(s, 1, 'L', 2);
  s.sap = 10;
  s = noDebuff(endTurn(s));
  assert.ok(s.trunk.length > n, 'ствол вырос');
  assert.equal(ofType(s, 'eagle')[0].at, s.trunk[s.trunk.length - 1].id);
});

// ---------------------------------------------------------------- раздел 8: погода

test('весенний дождь: +2 листа на руку', () => {
  let s = blank({ turn: 3 });
  nextDraw(s, 'rain');
  nextDraw(s, 'leaf');
  nextDraw(s, 'leaf');
  s = endTurn(s);
  assert.deepEqual(types(s), ['leaf', 'leaf']);
});

test('летний дождь: +1 ветка на руку', () => {
  let s = blank({ turn: 10 });
  nextDraw(s, 'rain');
  nextDraw(s, 'branch');
  s.decks.branch = [s.decks.branch[0]];
  s = endTurn(s);
  // раздача следующего хода тоже тянет ветку — её колода пуста, поэтому ветка одна
  assert.deepEqual(types(s), ['branch']);
});

test('осенний ливень смывает всё, кроме ствола, коры, веток, листьев, дупла и тех, кто в дупле (Q-30, 11-й круг)', () => {
  let s = blank({ turn: 18 });
  const [b] = addBranch(s, 1, 'L', 1);
  b.leafTop = card(s, 'leaf');
  row(s, 1).bark = card(s, 'bark');
  row(s, 2).hollow = { nuts: 1 };
  row(s, 3).hollow = { nuts: 0 };
  ent(s, 'nest', b.id, { card: card(s, 'nest'), laid: true });
  ent(s, 'bush', 'root');
  const sq = ent(s, 'squirrel', row(s, 2).id, { slot: 'hollow' });
  const ck = ent(s, 'cuckoo', row(s, 3).id, { slot: 'hollow' });
  s.moveBonus = -1;
  nextDraw(s, 'rain');
  s = endTurn(s);
  // белка осталась и уже уронила новый орех — его кучка у корня
  assert.deepEqual(Object.values(s.ents).filter((e) => e.type !== 'nutsFallen').map((e) => e.id).sort(), [sq.id, ck.id].sort(), 'в дупле белка и кукушка остались');
  assert.ok(row(s, 1).bark);
  assert.ok(row(s, 1).L[0].leafTop);
  assert.ok(row(s, 2).hollow);
  assert.equal(s.decks.sink.length, 1, 'гнездо вернулось в колоду (Q-30а)');
});

test('снег: живые пропускают ход; зимнее солнце (10-й круг) — оттепель, ствол +1', () => {
  let s = blank({ turn: 26, trunk: 5 });
  const [b] = addBranch(s, 5, 'L', 1);
  ent(s, 'bird', b.id, { in: 'none' });
  ent(s, 'snake', row(s, 1).id, { dir: 'up' });
  nextDraw(s, 'rain');
  s = endTurn(s);
  assert.equal(ofType(s, 'snake')[0].at, row(s, 2).id);
  nextDraw(s, 'sun');
  s = endTurn(s);
  assert.equal(ofType(s, 'snake')[0].at, row(s, 2).id, 'замёрзла');
  s = endTurn(s);
  assert.equal(ofType(s, 'snake')[0].at, row(s, 3).id, 'дальше один ход');
  let w = blank({ turn: 26, trunk: 5 });
  nextDraw(w, 'trunk');
  nextDraw(w, 'sun');
  w = endTurn(w);
  assert.equal(events(w, 'grow').filter((e) => e.why === 'thaw').length, 1, 'оттепель: ствол +1');
  assert.equal(w.trunk.length, 6);
  let bv = blank({ turn: 26, trunk: 5 });
  ent(bv, 'beaver', row(bv, 1).id);
  nextDraw(bv, 'trunk');
  nextDraw(bv, 'sun');
  bv = endTurn(bv);
  assert.equal(events(bv, 'thawNoGrow').length, 1, 'бобр держит рост — оттепель не растит');
});

test('осенний ветер сдувает листья, гнёзда, цветы, яблоки и дым', () => {
  let s = blank({ turn: 20 });
  const [b0, b1, b2] = addBranch(s, 1, 'L', 3);
  b0.leafTop = card(s, 'leaf');
  ent(s, 'nest', b0.id, { laid: true });
  ent(s, 'flower', b1.id);
  ent(s, 'apple', b2.id);
  s.fx.smoke = true;
  nextDraw(s, 'wind');
  s = endTurn(s);
  assert.equal(Object.keys(s.ents).length, 0);
  assert.equal(row(s, 1).L[0].leafTop, null);
  assert.equal(s.fx.smoke, false);
});

test('зимний ветер сдувает всех живых, объекты остаются', () => {
  let s = blank({ turn: 28 });
  const [b] = addBranch(s, 1, 'L', 1);
  const n = ent(s, 'nest', b.id, { laid: true });
  ent(s, 'bird', b.id, { in: n.id });
  ent(s, 'beetle', row(s, 3).id);
  row(s, 3).bark = card(s, 'bark');
  nextDraw(s, 'wind');
  s = endTurn(s);
  assert.deepEqual(Object.values(s.ents).map((e) => e.type), ['nest']);
});

test('летний ветер: бобр и медведь ×2 при следующем дебафе (Q-32)', () => {
  let s = blank({ turn: 12 });
  nextDraw(s, 'wind');
  let seen = null;
  setTracer((st) => { if (st.boost.debuff) seen = st.boost.debuff; });
  try { s = endTurn(s); } finally { setTracer(null); }
  assert.deepEqual(seen, { beaver: 2, bear: 2 });
  // 14-й круг: вредители следующего хода тянутся сразу в начале хода — усиление уже израсходовано
  assert.equal(s.boost.debuff, null);
});

test('весенний гром: все живые, кроме змеи, уходят в колоды', () => {
  let s = blank({ turn: 4 });
  const [b] = addBranch(s, 1, 'L', 1);
  ent(s, 'bird', b.id, { in: 'x' });
  ent(s, 'snake', row(s, 3).id, { skip: true });
  nextDraw(s, 'lightning');
  s = endTurn(s);
  assert.deepEqual(Object.values(s.ents).map((e) => e.type), ['snake']);
});

test('молния летом и осенью (10-й круг) бьёт в верхушку: верхняя клетка теряется, кора принимает удар', () => {
  let s = blank({ turn: 12 });
  addBranch(s, 3, 'L', 1);
  nextDraw(s, 'lightning');
  s = endTurn(s);
  assert.equal(s.trunk.length, 2, 'верхняя клетка ушла вместе с веткой');
  assert.equal(events(s, 'lightningTop').length, 1);
  let t = blank({ turn: 20 });
  row(t, 3).bark = card(t, 'bark');
  nextDraw(t, 'lightning');
  t = endTurn(t);
  assert.equal(t.trunk.length, 3, 'кора приняла удар');
  assert.equal(row(t, 3).bark, null);
});

test('зимняя молния снимает всю кору', () => {
  let s = blank({ turn: 30 });
  row(s, 1).bark = card(s, 'bark');
  row(s, 3).bark = card(s, 'bark');
  nextDraw(s, 'lightning');
  s = endTurn(s);
  assert.ok(s.trunk.every((t) => !t.bark));
});

test('весенний пожар: жжёт со следующего хода, по клетке за ход, кора защищает, гаснет сам после 2 ходов (07.12.2026)', () => {
  let s = blank({ turn: 4 });
  row(s, 1).bark = card(s, 'bark');
  nextDraw(s, 'wildfire');
  s = endTurn(s);
  assert.equal(s.fx.wildfire, true);
  assert.notEqual(row(s, 1).bark, null); // в ход прихода не жжёт
  assert.equal(s.trunk.length, 3);
  s = endTurn(s);
  assert.equal(row(s, 1).bark, null); // кора приняла огонь
  assert.equal(s.trunk.length, 3);
  s = endTurn(s);
  assert.equal(s.trunk.length, 2);
  s = endTurn(s); // третий ход — догорел сам
  assert.equal(s.trunk.length, 2);
  assert.equal(s.fx.wildfire, false);
});

test('весенний пожар: дождь тушит раньше', () => {
  let s = blank({ turn: 4 });
  nextDraw(s, 'wildfire');
  s = endTurn(s);
  nextDraw(s, 'rain');
  s = endTurn(s);
  assert.equal(s.trunk.length, 3); // 12-й круг: в первый ход горит только то, что в клетке
  assert.equal(s.fx.wildfire, false);
  s = endTurn(s);
  assert.equal(s.trunk.length, 3);
});

test('12-й круг: огонь в первый ход сжигает всё в нижней клетке и её ветки, во второй — саму клетку', () => {
  let s = blank({ trunk: 3, turn: 5 });
  nextDraw(s, 'wildfire');
  s = endTurn(s); // пожар пришёл, но ещё не жёг
  assert.equal(s.fx.wildfire, true);
  const c1 = row(s, 1);
  c1.bark = card(s, 'bark');
  const wolf = ent(s, 'wolf', c1.id, { born: s.turn });
  addBranch(s, 1, 'L', 1);
  row(s, 3).bark = card(s, 'bark');
  const lost0 = events(s, 'trunkLost').length;
  nextDraw(s, 'sun');
  s = endTurn(s);
  assert.equal(events(s, 'barkBurnt').length, 1, 'кора сгорела');
  assert.equal(row(s, 1).bark, null);
  assert.equal(s.ents[wolf.id], undefined, 'волк сгорел');
  assert.equal(row(s, 1).L.length + row(s, 1).R.length, 0, 'ветки клетки сгорели');
  assert.ok(row(s, 3).bark, 'выше огонь не достаёт');
  assert.equal(s.trunk.length, 3, 'клетка пока цела');
  assert.equal(events(s, 'trunkLost').length, lost0);
  nextDraw(s, 'sun');
  s = endTurn(s);
  assert.equal(s.trunk.length, 2, 'потом сгорела сама клетка');
});

test('12-й круг: зимой цветок не приходит, пока в колоде есть другие карты', () => {
  let s = blank({ trunk: 3, turn: 5 });
  while (seasonOf(s.turn) !== 'winter') s.turn++;
  const deck = s.decks.buff;
  deck.length = 0;
  for (let k = 0; k < 6; k++) nextDraw(s, 'flower');
  nextDraw(s, 'bark');
  s.hand = [];
  s = endTurn(s);
  const types = s.hand.map((id) => s.cards[id].type);
  assert.ok(types.includes('bark'), 'пришла кора, хотя сверху колоды лежат цветы');
});

test('весенний пожар не сжигает единственную клетку в ход прихода', () => {
  let s = blank({ trunk: 1, turn: 4 });
  nextDraw(s, 'wildfire');
  s = endTurn(s);
  assert.equal(s.phase, 'player');
  assert.equal(s.trunk.length, 1);
});

test('Q-37 + 8-й круг: ствол не растёт, пока на дереве бобр или короед; гусеница рост не держит', () => {
  for (const pest of ['beaver', 'beetle', 'caterpillarGreen']) {
    let s = blank({ trunk: 3, turn: 3 });
    if (pest === 'caterpillarGreen') {
      const [b1, b2] = addBranch(s, 2, 'L', 2);
      b1.leafTop = card(s, 'leaf');
      b2.leafTop = card(s, 'leaf');
      ent(s, pest, b1.id, { slot: 'leafTop' });
    } else {
      for (let r = 1; r <= 3; r++) row(s, r).bark = card(s, 'bark');
      ent(s, pest, row(s, pest === 'beaver' ? 1 : 3).id);
    }
    nextDraw(s, 'trunk');
    s = endTurn(s);
    if (pest === 'caterpillarGreen') {
      assert.equal(events(s, 'grow').length, 1, pest);
      continue;
    }
    assert.equal(events(s, 'grow').length, 0, pest);
    assert.equal(events(s, 'growBlocked')[0].why, 'pest');
  }
});

test('Q-37: ствол не растёт во время пожара и растёт без помех', () => {
  let s = blank({ trunk: 3, turn: 3 });
  s.fx.wildfire = true;
  row(s, 1).bark = card(s, 'bark');
  nextDraw(s, 'trunk');
  s = endTurn(s);
  assert.equal(s.trunk.length, 3);
  assert.equal(events(s, 'growBlocked')[0].why, 'fire');
  s = blank({ trunk: 3, turn: 3 });
  nextDraw(s, 'trunk');
  s = endTurn(s);
  assert.equal(s.trunk.length, 4);
});

test('летний пожар сжигает ветки у 2 клеток, ствол цел', () => {
  let s = blank({ turn: 11 });
  addBranch(s, 1, 'L', 2);
  addBranch(s, 2, 'R', 1);
  addBranch(s, 3, 'L', 1);
  nextDraw(s, 'wildfire');
  s = endTurn(s);
  assert.equal(B.allBranchCells(s).length, 1 + 2 + 1 - events(s, 'branchCellLost').length);
  assert.equal(events(s, 'fireBranches').length, 2);
  assert.equal(s.trunk.length, 3);
});

test('осенний дым: живых не посадить, дебафы уходят; конец осени снимает дым (Q-35)', () => {
  let s = blank({ turn: 23 });
  addBranch(s, 1, 'L', 1);
  nextDraw(s, 'wildfire');
  s = endTurn(s);
  assert.equal(s.fx.smoke, true);
  assert.equal(legalTargets(s, hand(s, 'bird')).length, 0);
  nextDraw(s, 'beaver');
  s = endTurn(s);
  assert.equal(ofType(s, 'beaver').length, 0);
  assert.equal(s.fx.smoke, false, 'ход 25 — зима');
});

test('гололёд (10-й круг): зимний «пожар» на следующий ход не пускает бобра, медведя, лося, змею, волка', () => {
  let s = blank({ turn: 26 });
  nextDraw(s, 'wildfire');
  s = endTurn(s);
  assert.equal(s.fx.wildfire, false, 'зимой пожара нет');
  assert.equal(events(s, 'iceStarts').length, 1);
  nextDraw(s, 'beaver');
  s = endTurn(s);
  assert.equal(ofType(s, 'beaver').length, 0);
  assert.equal(events(s, 'debuffBack').at(-1).why, 'ice');
  nextDraw(s, 'vole');
  s = endTurn(s);
  assert.equal(ofType(s, 'vole').length, 1, 'полёвку не держит, и гололёд — на один ход');
  nextDraw(s, 'beaver');
  s = endTurn(s);
  assert.equal(ofType(s, 'beaver').length, 1, 'через ход бобр пришёл');
});

test('летнее солнце: игрок убирает крайнюю клетку ветки (Q-31)', () => {
  let s = blank({ turn: 13 });
  const [, outer] = addBranch(s, 1, 'L', 2);
  nextDraw(s, 'sun');
  s = endTurn(s);
  assert.equal(s.phase, 'choice');
  assert.deepEqual(s.pending.options, [outer.id]);
  s = applyAction(s, { type: 'choose', target: outer.id });
  assert.equal(row(s, 1).L.length, 1);
  assert.equal(s.phase, 'player');
});

test('осеннее солнце: змея ходит на 2 клетки', () => {
  let s = blank({ turn: 18, trunk: 6 });
  ent(s, 'snake', row(s, 1).id, { dir: 'up' });
  nextDraw(s, 'sun');
  s = endTurn(s);
  assert.equal(ofType(s, 'snake')[0].at, row(s, 2).id);
  s = endTurn(s);
  assert.equal(ofType(s, 'snake')[0].at, row(s, 4).id);
});

test('трава только на пустой корень; куст на траву заменяет её (решение 07.12.2026)', () => {
  let s = blank();
  ent(s, 'bush', 'root', { eaten: 0 });
  const g = hand(s, 'grass');
  assert.equal(legalTargets(s, g).length, 0);
  assert.equal(noTargetReason(s, g), 'bushExists');
  s = blank();
  ent(s, 'grass', 'root');
  s = play(s, 'bush', { cell: 'root' });
  assert.equal(ofType(s, 'grass').length, 0);
  assert.equal(ofType(s, 'bush').length, 1);
});

test('пожаров в колоде погоды 4 (решение 07.12.2026)', () => {
  const s = createGame('fires');
  assert.equal(Object.values(s.cards).filter((c) => c.type === 'wildfire').length, 4);
});

// ---------------------------------------------------------------- 6-й круг (решения владельца 08.12.2026)

test('лось (tree-v32): топчет траву; куст — объедает его и уходит; иначе сдирает кору с нижней клетки и уходит; орехи не ест', () => {
  let s = blank({ trunk: 3, turn: 10 });
  row(s, 1).bark = card(s, 'bark');
  row(s, 2).bark = card(s, 'bark');
  row(s, 3).bark = card(s, 'bark');
  row(s, 3).hollow = { nuts: 1 };
  nextDraw(s, 'moose');
  s = endTurn(s);
  assert.equal(ofType(s, 'moose').length, 1);
  s = endTurn(s);
  assert.equal(row(s, 1).bark, null);
  assert.ok(row(s, 2).bark);
  assert.equal(ofType(s, 'moose').length, 0, 'содрал кору — ушёл');
  assert.equal(events(s, 'mooseLeaves').length, 1);
  let t = blank({ trunk: 3, turn: 10 });
  row(t, 3).hollow = { nuts: 1 };
  row(t, 1).bark = card(t, 'bark');
  ent(t, 'bush', 'root');
  ent(t, 'moose', 'root');
  t = endTurn(t);
  assert.equal(row(t, 3).hollow.nuts, 1, 'орехи не тронул');
  assert.ok(row(t, 1).bark, 'кору не тронул — ел куст');
  assert.equal(events(t, 'mooseEatsBush').length, 1);
  assert.equal(ofType(t, 'moose').length, 0, 'поел — ушёл');
});

test('лось: рост ствола не останавливает; дождь в любое время года и медведь прогоняют, змея кусает', () => {
  let s = blank({ trunk: 3, turn: 20 });
  ent(s, 'moose', 'root');
  row(s, 1).bark = card(s, 'bark');
  nextDraw(s, 'rain');
  s = endTurn(s);
  assert.equal(ofType(s, 'moose').length, 0);
  let t = blank({ trunk: 3, turn: 10 });
  ent(t, 'moose', 'root');
  nextDraw(t, 'bear');
  t = endTurn(t);
  assert.equal(ofType(t, 'moose').length, 0);
  let u = blank({ trunk: 3, turn: 10 });
  u.moveBonus = -1;
  ent(u, 'moose', 'root');
  nextDraw(u, 'snake');
  u = endTurn(u);
  assert.equal(ofType(u, 'snake').length, 1);
  let v = blank({ trunk: 3, turn: 10 });
  ent(v, 'moose', 'root');
  v.decks.trunk.push(card(v, 'trunk', 'trunk'));
  v = endTurn(v);
  assert.equal(v.trunk.length, 4, 'лось не мешает росту');
});

test('волк: прогоняет одного бобра, воем сгоняет птиц с клеток ствола 1–4 и уходит', () => {
  let s = blank({ trunk: 6, turn: 10 });
  s.moveBonus = -1;
  ent(s, 'beaver', row(s, 1).id);
  ent(s, 'beaver', row(s, 1).id);
  const [b2] = addBranch(s, 2, 'L', 1);
  const [b6] = addBranch(s, 6, 'R', 1);
  ent(s, 'bird', b2.id);
  ent(s, 'bird', b6.id);
  ent(s, 'woodpecker', row(s, 4).id);
  nextDraw(s, 'wolf');
  s = endTurn(s);
  assert.equal(ofType(s, 'beaver').length, 1);
  assert.equal(ofType(s, 'bird').length, 1);
  assert.equal(ofType(s, 'bird')[0].at, b6.id);
  assert.equal(ofType(s, 'woodpecker').length, 0);
  assert.equal(events(s, 'wolfHowls').length, 1);
  assert.equal(Object.values(s.ents).filter((e) => e.type === 'wolf').length, 0);
});

test('ураган сдувает все листья', () => {
  let s = blank({ trunk: 3, turn: 10 });
  const [a, b] = addBranch(s, 1, 'L', 2);
  a.leafTop = card(s, 'leaf');
  a.leafBottom = card(s, 'leaf');
  b.leafTop = card(s, 'leaf');
  nextDraw(s, 'hurricane');
  s = endTurn(s);
  assert.equal(B.allLeaves(s).length, 0);
  assert.equal(events(s, 'hurricane')[0].n, 3);
});

test('ёж: у корня, ест короеда или гусеницу на клетках 1–2; поел — ушёл (14-й круг), иначе уходит через 2 хода', () => {
  let s = blank({ trunk: 4, turn: 5 });
  row(s, 1).bark = card(s, 'bark');
  row(s, 2).bark = card(s, 'bark');
  ent(s, 'beetle', row(s, 2).id);
  const [b4] = addBranch(s, 4, 'L', 1);
  b4.leafTop = card(s, 'leaf');
  b4.leafBottom = card(s, 'leaf');
  ent(s, 'caterpillarGreen', b4.id, { slot: 'leafTop', born: 99 });
  const id = hand(s, 'hedgehog');
  assert.deepEqual(legalTargets(s, id), [{ cell: 'root' }]);
  s = applyAction(s, { type: 'play', card: id, target: { cell: 'root' } });
  assert.equal(legalTargets(s, hand(s, 'hedgehog')).length, 0, 'ёж один');
  s.hand = [];
  s = endTurn(s);
  assert.equal(events(s, 'hedgehogEats').length, 1);
  assert.equal(ofType(s, 'beetle').length, 0);
  assert.equal(ofType(s, 'caterpillarGreen').length, 1, 'гусеницу на 4-й клетке ежу не достать');
  assert.equal(ofType(s, 'hedgehog').length, 0, 'поел — ушёл');
  assert.equal(events(s, 'hedgehogLeaves').length, 1);
  let t = blank({ trunk: 3, turn: 5 });
  t = play(t, 'hedgehog', { cell: 'root' });
  t.hand = [];
  t = endTurn(t);
  t = endTurn(t);
  assert.equal(ofType(t, 'hedgehog').length, 1, 'есть некого — ещё сидит');
  t = endTurn(t);
  assert.equal(ofType(t, 'hedgehog').length, 0, 'через 2 хода ушёл');
});

test('ёж (14-й круг): прогнал змею у корня — сразу уходит; бросок нацелен на змею', () => {
  let s = blank({ trunk: 3, turn: 5 });
  const sn = ent(s, 'snake', 'root');
  s = play(s, 'hedgehog', { cell: 'root' });
  assert.equal(ofType(s, 'snake').length, 0);
  assert.equal(events(s, 'hedgehogChases')[0].who, sn.id);
  assert.equal(ofType(s, 'hedgehog').length, 0);
  assert.equal(events(s, 'hedgehogLeaves').length, 1);
});

test('муравейник (tree-v32): при выкладке ловит гусеницу или листоеда, кто пришёл раньше всех, и пропадает; бобра и волка не трогает', () => {
  let s = blank({ trunk: 3, turn: 5 });
  const b1 = ent(s, 'beaver', row(s, 1).id, { born: 99 });
  const [br] = addBranch(s, 1, 'L', 1);
  br.leafTop = card(s, 'leaf');
  const lb = ent(s, 'leafBeetle', br.id, { born: 99, slot: 'leaf' });
  s = play(s, 'anthill', { cell: 'root' });
  assert.equal(s.ents[lb.id], undefined, 'листоеда поймали');
  assert.ok(s.ents[b1.id], 'бобра не тронул');
  assert.equal(ofType(s, 'anthill').length, 0, 'муравейник пропал');
  assert.equal(events(s, 'anthillGone')[0].why, 'used');
});

test('муравейник (tree-v32): не пускает первую гусеницу или листоеда, медведь разоряет его и уходит; бобра, волка, лося пускает; живёт 2 хода', () => {
  for (const type of ['leafBeetle', 'bear']) {
    let s = blank({ trunk: 3, turn: 5 });
    const [br] = addBranch(s, 1, 'L', 1);
    br.leafTop = card(s, 'leaf');
    s = play(s, 'anthill', { cell: 'root' });
    assert.equal(ofType(s, 'anthill').length, 1, 'гнать некого — стоит');
    s.moveBonus = -1;
    nextDraw(s, type);
    s = endTurn(s);
    assert.ok(events(s, 'debuffBack').some((e) => e.what === type && e.why === 'anthill'), type);
    assert.equal(ofType(s, 'anthill').length, 0, `${type}: муравейник пропал`);
    assert.equal(ofType(s, type).length, 0, `${type}: на дерево не попал`);
  }
  for (const type of ['beaver', 'wolf', 'moose']) {
    let s = blank({ trunk: 3, turn: 5 });
    s = play(s, 'anthill', { cell: 'root' });
    s.moveBonus = -1;
    nextDraw(s, type);
    s = endTurn(s);
    assert.ok(!events(s, 'debuffBack').some((e) => e.why === 'anthill'), `${type}: пустил`);
    assert.equal(ofType(s, 'anthill').length, 1, `${type}: муравейник стоит`);
  }
  let s = blank({ trunk: 3, turn: 5 });
  s = play(s, 'anthill', { cell: 'root' });
  s = endTurn(s);
  s = endTurn(s);
  assert.equal(ofType(s, 'anthill').length, 1, 'после 2-го хода ещё стоит до фазы существ');
  s = endTurn(s);
  assert.equal(ofType(s, 'anthill').length, 0, 'на 3-й ход пропал');
});


test('змея пугает взрослую птицу: та перелетает в свободное гнездо или на самую высокую ветку', () => {
  let s = blank({ trunk: 4, turn: 10 });
  s.moveBonus = -1;
  const [b1] = addBranch(s, 1, 'L', 1);
  const [b3] = addBranch(s, 3, 'R', 1);
  const [b4] = addBranch(s, 4, 'L', 1);
  const bird = ent(s, 'bird', row(s, 1).id);
  const nest = ent(s, 'nest', b3.id, { laid: true });
  nextDraw(s, 'snake');
  s = endTurn(s);
  assert.equal(s.ents[bird.id].at, b3.id);
  assert.equal(s.ents[bird.id].in, nest.id);
  let t = blank({ trunk: 4, turn: 10 });
  t.moveBonus = -1;
  addBranch(t, 1, 'L', 1);
  const [c4] = addBranch(t, 4, 'L', 1);
  const bird2 = ent(t, 'bird', row(t, 1).id);
  nextDraw(t, 'snake');
  t = endTurn(t);
  assert.equal(t.ents[bird2.id].at, c4.id);
  assert.ok(b1 && b4);
});

test('птица ест короеда', () => {
  let s = blank({ trunk: 3, turn: 5 });
  row(s, 2).bark = card(s, 'bark');
  ent(s, 'beetle', row(s, 2).id);
  const [b] = addBranch(s, 1, 'L', 1);
  s = play(s, 'bird', { cell: b.id });
  assert.equal(ofType(s, 'beetle').length, 0);
  assert.equal(events(s, 'birdEats')[0].what, 'beetle');
});

test('дождь весной и летом растит ствол на 2 клетки (11-й круг), если рост не запрещён; осенью — нет', () => {
  for (const [turn, grow] of [[5, 2], [12, 2], [20, 0]]) {
    let s = blank({ trunk: 3, turn });
    for (let k = 0; k < 4; k++) s.decks.trunk.push(card(s, 'trunk', 'trunk'));
    nextDraw(s, 'rain');
    const before = s.trunk.length;
    s = endTurn(s);
    // +2 от дождя (если положено) и +1 обычный рост в начале следующего хода
    assert.equal(s.trunk.length - before, 1 + grow, `ход ${turn}`);
  }
  let s = blank({ trunk: 3, turn: 5 });
  s.decks.trunk.push(card(s, 'trunk', 'trunk'));
  ent(s, 'beaver', row(s, 1).id, { born: 99 });
  s.moveBonus = -1;
  nextDraw(s, 'rain');
  s = endTurn(s);
  assert.equal(s.log.filter((e) => e.type === 'grow' && e.why === 'rain').length, 0, 'бобр на дереве — дождь не растит');
});

test('пышная крона (18.12.2026): 2 ветки по 3 клетки с любых сторон — ствол растёт на 2 в любой сезон', () => {
  let s = blank({ trunk: 4, turn: 5 });
  for (let k = 0; k < 4; k++) s.decks.trunk.push(card(s, 'trunk', 'trunk'));
  addBranch(s, 1, 'L', 3); addBranch(s, 2, 'L', 2); addBranch(s, 3, 'R', 2);
  s = endTurn(s);
  assert.equal(s.trunk.length, 5, 'одна ветка в 3 клетки — растёт на 1');
  for (const turn of [5, 13, 21, 27]) {
    let t = blank({ trunk: 4, turn });
    for (let k = 0; k < 4; k++) t.decks.trunk.push(card(t, 'trunk', 'trunk'));
    addBranch(t, 1, 'L', 3); addBranch(t, 3, 'L', 3);
    t = endTurn(t);
    assert.equal(t.trunk.length, 6, `ход ${turn}: две ветки по 3 с одной стороны — растёт на 2`);
    assert.equal(events(t, 'grow').filter((e) => e.why === 'crown').length, 1);
  }
  let u = blank({ trunk: 4, turn: 5 });
  for (let k = 0; k < 4; k++) u.decks.trunk.push(card(u, 'trunk', 'trunk'));
  addBranch(u, 1, 'L', 3); addBranch(u, 2, 'R', 3);
  ent(u, 'beaver', row(u, 1).id, { born: 99 });
  u.moveBonus = -1;
  u = endTurn(u);
  assert.equal(events(u, 'grow').length, 0, 'рост держит вредитель — крона не помогает');
});

test('зимой карта пожара — «Гололёд» в шкале погоды и в журнале (11-й круг)', () => {
  let s = blank({ trunk: 3, turn: 26 });
  nextDraw(s, 'wildfire');
  s = endTurn(s);
  assert.equal(s.track[s.track.length - 1], 'ice');
  assert.equal(events(s, 'weather')[0].what, 'ice');
  assert.equal(s.fx.ice, 27);
});

test('прогноз погоды: виден заранее, приходит именно он; сменить нельзя (7-й круг)', () => {
  let s = createGame('fc1');
  assert.ok(s.fc.weather);
  assert.throws(() => applyAction(s, { type: 'reroll', card: s.hand[0] }));
  const w = s.fc.weather;
  s = endTurn(s);
  assert.equal(s.log.find((e) => e.type === 'weather').what, s.cards[w].type);
});

test('колоды 6-го круга: лось 3, волк 2, ураган 2, ёж 2, муравейник 2; орлов 3, кукушек 4, дебафов 4-4-5-5 (tree-v33)', () => {
  const s = createGame('decks6');
  const count = (deck, type) => Object.values(s.cards).filter((c) => c.deck === deck && c.type === type).length;
  assert.equal(count('debuff', 'moose'), 3);
  assert.equal(count('debuff', 'wolf'), 2);
  assert.equal(count('debuff', 'hurricane'), 2);
  assert.equal(count('buff', 'hedgehog'), 2);
  assert.equal(count('buff', 'anthill'), 2);
  assert.equal(count('debuff', 'beaver'), 8);
  for (const x of ['vole', 'crow', 'leafBeetle', 'fungus']) assert.equal(count('debuff', x), 3, x);
  assert.deepEqual(s.cfg.debuffs, [5, 5, 6, 6]);
  assert.equal(count('debuff', 'fox'), 1, 'лиса 1 (tree-v33)');
  assert.equal(count('debuff', 'boar'), 1, 'кабан 1 (tree-v33)');
  assert.equal(count('debuff', 'eagle'), 3, 'орлов 3 (10-й круг)');
  assert.equal(count('debuff', 'cuckoo'), 4, 'кукушек 4 (10-й круг)');
});

// ---------------------------------------------------------------- 8-й круг (решения владельца 09.12.2026)

test('гусеница не даёт удлинить ветку, на которой сидит; новую ветку рядом — можно', () => {
  let s = blank({ trunk: 3, turn: 5 });
  const [b] = addBranch(s, 1, 'L', 1);
  b.leafTop = card(s, 'leaf');
  ent(s, 'caterpillarGreen', b.id, { slot: 'leafTop' });
  const id = hand(s, 'branch', 'branch');
  const ts = legalTargets(s, id);
  assert.ok(!ts.some((x) => x.cell === row(s, 1).id && x.side === 'L'), 'левую ветку не удлинить');
  assert.ok(ts.some((x) => x.cell === row(s, 1).id && x.side === 'R'), 'правую начать можно');
});

test('одинаковых вредителей на дереве по одному: второй бобр не приходит, вместо него тянется другой', () => {
  let s = blank({ trunk: 4, turn: 5 });
  for (let r = 1; r <= 4; r++) row(s, r).bark = card(s, 'bark');
  ent(s, 'beaver', row(s, 1).id, { born: 99 });
  s.moveBonus = -1;
  nextDraw(s, 'beetle');
  nextDraw(s, 'beaver');
  s.decks.debuff.reverse(); // порядок не важен: тянется случайно; проверяем итог
  s = endTurn(s);
  assert.equal(ofType(s, 'beaver').length, 1);
  assert.equal(ofType(s, 'beetle').length, 1);
});

test('полёвка: держит рост ствола, ёж её съедает и не пускает, упавшие орехи — съест и уйдёт', () => {
  let s = blank({ trunk: 3, turn: 5 });
  nextDraw(s, 'vole');
  s = endTurn(s);
  assert.equal(ofType(s, 'vole').length, 1);
  s.decks.trunk.push(card(s, 'trunk', 'trunk'));
  s = endTurn(s);
  assert.equal(events(s, 'growBlocked').at(-1).why, 'vole');
  s = play(s, 'hedgehog', { cell: 'root' });
  assert.equal(ofType(s, 'vole').length, 0, 'ёж съел');
  assert.equal(ofType(s, 'hedgehog').length, 0, 'съел — ушёл (14-й круг)');
  ent(s, 'hedgehog', 'root', { born: s.turn });
  nextDraw(s, 'vole');
  s = endTurn(s);
  assert.equal(events(s, 'debuffBack').at(-1).why, 'hedgehog');
  let t = blank({ trunk: 3, turn: 5 });
  ent(t, 'vole', 'root');
  ent(t, 'nutsFallen', 'root');
  t = endTurn(t);
  assert.equal(ofType(t, 'vole').length, 0);
  assert.equal(ofType(t, 'nutsFallen').length, 0);
});

test('трутовик: садится на нижнюю клетку без коры и через ход сгнаивает её; кора и дятел спасают', () => {
  let s = blank({ trunk: 3, turn: 5 });
  row(s, 1).bark = card(s, 'bark');
  nextDraw(s, 'fungus');
  s = endTurn(s);
  const f = ofType(s, 'fungus')[0];
  assert.equal(f.at, row(s, 2).id, 'нижняя клетка без коры');
  s = endTurn(s);
  assert.equal(ofType(s, 'fungus').length, 0);
  assert.ok(s.log.some((e) => e.type === 'trunkLost' && e.cause === 'fungus'));
  let k = blank({ trunk: 3, turn: 5 });
  ent(k, 'fungus', row(k, 1).id);
  k = play(k, 'bark', { cell: row(k, 1).id });
  k = endTurn(k);
  assert.equal(events(k, 'fungusDies').length, 1);
  assert.equal(k.trunk.length, 3);
  let w = blank({ trunk: 3, turn: 5 });
  ent(w, 'fungus', row(w, 1).id);
  w = play(w, 'woodpecker', { cell: row(w, 3).id });
  assert.equal(ofType(w, 'fungus').length, 0, 'дятел съел');
});

test('ворона (10-й круг): пустое гнездо → яйцо → воронёнок → ворона; иначе орех; иначе край случайной ветки', () => {
  let s = blank({ trunk: 3, turn: 5 });
  const [b, b2] = addBranch(s, 1, 'L', 2);
  const nest = ent(s, 'nest', b.id);
  const nest2 = ent(s, 'nest', b2.id);
  ent(s, 'bird', b2.id, { in: nest2.id });
  nextDraw(s, 'crow');
  s = noDebuff(endTurn(s));
  assert.equal(ofType(s, 'crow')[0].in, nest.id, 'села в пустое гнездо');
  s = noDebuff(endTurn(s));
  assert.equal(ofType(s, 'crow').length, 0, 'отложила яйцо и улетела');
  assert.equal(ofType(s, 'crowEgg')[0].in, nest.id);
  s = noDebuff(endTurn(s));
  assert.equal(ofType(s, 'crowChick')[0].in, nest.id, 'воронёнок');
  const len = row(s, 1).L.length;
  s = noDebuff(endTurn(s));
  assert.equal(ofType(s, 'crowChick').length, 0, 'вырос');
  assert.equal(events(s, 'youngGrows').length, 1);
  assert.equal(ofType(s, 'crow').length, 0, 'другого пустого гнезда нет — сломал ветку и улетел');
  assert.equal(row(s, 1).L.length, len - 1);
  let n = blank({ trunk: 3, turn: 5 });
  addBranch(n, 1, 'L', 2);
  ent(n, 'nutsFallen', 'root', { n: 1 });
  ent(n, 'bush', 'root');
  nextDraw(n, 'crow');
  n = endTurn(n);
  assert.equal(ofType(n, 'nutsFallen').length, 0, 'украла орех');
  assert.equal(row(n, 1).L.length, 2, 'ветки целы');
  assert.equal(ofType(n, 'crow').length, 0, 'сразу улетела');
  let t = blank({ trunk: 3, turn: 5 });
  addBranch(t, 1, 'L', 2);
  nextDraw(t, 'crow');
  t = endTurn(t);
  assert.equal(row(t, 1).L.length, 1, 'сразу отломан край ветки');
  assert.equal(ofType(t, 'crow').length, 0, 'улетела');
});

test('орёл (10-й круг): змея → бобр → любая птица → пустое гнездо (яйцо, орлёнок) → сторожит верхушку', () => {
  let s = blank({ trunk: 3, turn: 5 });
  const [b] = addBranch(s, 2, 'L', 1);
  ent(s, 'crow', b.id);
  nextDraw(s, 'eagle');
  s = noDebuff(endTurn(s));
  assert.equal(events(s, 'eagleTakes')[0].what, 'crow', 'птица-вредитель тоже');
  const nest = ent(s, 'nest', b.id);
  nextDraw(s, 'eagle');
  s = noDebuff(endTurn(s));
  assert.equal(ofType(s, 'eagle')[0].in, nest.id, 'сел в гнездо');
  s = noDebuff(endTurn(s));
  assert.equal(ofType(s, 'eagleEgg').length, 1);
  s = noDebuff(endTurn(s));
  assert.equal(ofType(s, 'eagleChick').length, 1);
  ent(s, 'snake', row(s, 1).id);
  s = noDebuff(endTurn(s));
  assert.equal(ofType(s, 'snake').length, 0, 'выросший орёл забрал змею');
  let g = blank({ trunk: 3, turn: 5 });
  nextDraw(g, 'eagle');
  g = endTurn(g);
  assert.ok(ofType(g, 'eagle')[0].guard, 'никого нет — сторожит верхушку');
});

test('волк (10-й круг): пугает птиц на клетках 1–5, в том числе ворону; орла не пугает', () => {
  let s = blank({ trunk: 6, turn: 5 });
  ent(s, 'crow', row(s, 5).id);
  ent(s, 'eagle', row(s, 3).id, { guard: true });
  const [b6] = addBranch(s, 6, 'L', 1);
  ent(s, 'bird', b6.id, { in: 'none' });
  nextDraw(s, 'wolf');
  s = endTurn(s);
  assert.equal(ofType(s, 'crow').length, 0);
  assert.equal(ofType(s, 'eagle').length, 1);
  assert.equal(ofType(s, 'bird').length, 1, '6-я клетка вне воя');
});

test('медведь (tree-v32): ветер не прогоняет, ураган прогоняет; муравейник того, кто на дереве, не гонит', () => {
  let s = blank({ trunk: 3, turn: 5 });
  ent(s, 'bear', row(s, 1).id);
  s = play(s, 'anthill', { cell: 'root' });
  assert.equal(ofType(s, 'bear').length, 1, 'муравейник не прогнал');
  nextDraw(s, 'wind');
  s = endTurn(s);
  assert.equal(events(s, 'bearBlown').length, 0, 'весенний ветер не гонит');
  let u = blank({ trunk: 3, turn: 12 });
  ent(u, 'bear', row(u, 1).id);
  nextDraw(u, 'hurricane');
  u = endTurn(u);
  assert.equal(ofType(u, 'bear').length, 0, 'ураган прогнал');
});

test('ветки-заслон (10-й круг): по две клетки с обеих сторон принимают укус бобра', () => {
  let s = blank({ trunk: 3, turn: 5 });
  addBranch(s, 1, 'L', 2);
  addBranch(s, 1, 'R', 2);
  ent(s, 'beaver', row(s, 1).id);
  s = endTurn(s);
  assert.equal(s.trunk.length, 3, 'ствол цел');
  assert.equal(events(s, 'branchShield').length, 1);
});

test('рука (10-й круг): можно держать 5 карт', () => {
  let s = blank();
  for (let i = 0; i < 5; i++) hand(s, 'nest');
  assert.doesNotThrow(() => endTurn(s));
});

test('листоед (tree-v29): садится на лист, держит рост, −1 свет за ход; на следующий ход съедает лист и уходит; птица склёвывает', () => {
  let s = blank({ trunk: 3, turn: 5 });
  s.cfg.sap = { start: 0, base: 0, perLeaf: 0, grow: 0, cap: 10, price: {} };
  s.sap = 5;
  const [b0] = addBranch(s, 1, 'L', 2);
  b0.leafTop = card(s, 'leaf');
  nextDraw(s, 'leafBeetle');
  s = endTurn(s);
  const m = ofType(s, 'leafBeetle')[0];
  assert.equal(m.at, b0.id);
  assert.equal(s.trunk.length, 3, 'ствол не вырос');
  assert.equal(events(s, 'dark').at(-1).cause, 'leafBeetle');
  s = noDebuff(endTurn(s));
  assert.equal(B.branchCell(s, b0.id).leafTop, null, 'лист съеден');
  assert.equal(ofType(s, 'leafBeetle').length, 0, 'ушёл');
  let t = blank({ trunk: 3, turn: 5 });
  const [c0] = addBranch(t, 1, 'L', 2);
  c0.leafTop = card(t, 'leaf');
  ent(t, 'leafBeetle', c0.id, { slot: 'leaf' });
  const [d] = addBranch(t, 2, 'R', 1);
  t = play(t, 'bird', { cell: d.id });
  t = endTurn(t);
  assert.equal(ofType(t, 'leafBeetle').length, 0, 'птица склевала');
  let u = blank({ trunk: 3, turn: 5 });
  addBranch(u, 1, 'L', 1);
  nextDraw(u, 'leafBeetle');
  u = endTurn(u);
  assert.equal(events(u, 'debuffBack').at(-1).why, 'noLeaf', 'без листьев не приходит');
});

// Яйца на земле — решение владельца 10.12.2026.
test('яйца: птица в гнезде каждый ход несёт яйцо, оно падает; пустое гнездо яйца не даёт', () => {
  let s = blank({ trunk: 3, turn: 5 });
  addBranch(s, 2, 'L', 1);
  addBranch(s, 3, 'R', 1);
  const n1 = ent(s, 'nest', row(s, 2).L[0].id);
  ent(s, 'bird', row(s, 2).L[0].id, { in: n1.id });
  ent(s, 'nest', row(s, 3).R[0].id);
  s = endTurn(s);
  assert.equal(s.groundEggs, 1);
  assert.equal(events(s, 'eggFalls').length, 1);
  assert.equal(ofType(s, 'egg').length, 0, 'в пустом гнезде яйца нет');
  s = endTurn(s);
  assert.equal(s.groundEggs, 2, 'яйца копятся');
});

test('яйца: полёвка и змея съедают одно и уходят, волк не ест', () => {
  for (const type of ['vole', 'snake']) {
    let s = blank({ trunk: 3, turn: 5 });
    s.groundEggs = 2;
    nextDraw(s, type);
    s = endTurn(s);
    assert.equal(ofType(s, type).length, 0, type);
    assert.equal(s.groundEggs, 1, type);
    assert.equal(events(s, 'eggsGone').at(-1).what, type);
  }
  let w = blank({ trunk: 3, turn: 5 });
  w.groundEggs = 2;
  nextDraw(w, 'wolf');
  w = endTurn(w);
  assert.equal(w.groundEggs, 2, 'волк яйца не ест');
});

test('яйца (tree-v32): бобр яйца не ест; медведь при двух съедает оба и уходит', () => {
  let s = blank({ trunk: 3, turn: 5 });
  s.groundEggs = 3;
  nextDraw(s, 'beaver');
  s = endTurn(s);
  assert.equal(ofType(s, 'beaver').length, 1);
  assert.equal(s.groundEggs, 3);
  let u = blank({ trunk: 3, turn: 5 });
  u.groundEggs = 3;
  nextDraw(u, 'bear');
  u = endTurn(u);
  assert.equal(ofType(u, 'bear').length, 0);
  assert.equal(u.groundEggs, 1);
});

test('белка (tree-v32): свободного дупла нет — съедает трутовик и уходит', () => {
  let s = blank({ trunk: 3, turn: 5 });
  const f = ent(s, 'fungus', row(s, 2).id);
  s.sap = 10;
  s = play(s, 'squirrel', { cell: row(s, 2).id, obj: f.id });
  assert.equal(ofType(s, 'fungus').length, 0);
  assert.equal(ofType(s, 'squirrel').length, 0);
  assert.equal(events(s, 'squirrelEatsFungus').length, 1);
});

test('пчела на кусте (опыт): ход отпугивает бобра и лося', () => {
  let s = blank({ trunk: 3, turn: 5 });
  s.cfg.beeBush = true;
  const bu = ent(s, 'bush', 'root');
  ent(s, 'beaver', row(s, 1).id);
  s.sap = 10;
  s = play(s, 'bee', { cell: 'bush', obj: bu.id });
  assert.equal(ofType(s, 'beaver').length, 0, 'бобра отпугнула');
  nextDraw(s, 'moose');
  s = endTurn(s);
  assert.ok(events(s, 'debuffBack').some((e) => e.what === 'moose' && e.why === 'beeBush'));
  assert.equal(ofType(s, 'bee').length, 1);
  s = endTurn(s);
  assert.equal(ofType(s, 'bee').length, 0, 'посидела ход — улетела');
});

test('яйца: тот, кто уже на дереве, их не ест; ливень и ураган уносят', () => {
  let s = blank({ trunk: 3, turn: 5 });
  ent(s, 'vole', 'root');
  s.groundEggs = 1;
  s = endTurn(s);
  assert.equal(s.groundEggs, 1);
  assert.equal(ofType(s, 'vole').length, 1);
  let r = blank({ trunk: 3, turn: 20 });
  r.groundEggs = 2;
  nextDraw(r, 'rain');
  r = endTurn(r);
  assert.equal(r.groundEggs, 0, 'осенний ливень смыл');
  assert.equal(events(r, 'eggsWashed')[0].cause, 'downpour');
  let u = blank({ trunk: 3, turn: 5 });
  u.groundEggs = 2;
  nextDraw(u, 'hurricane');
  u = endTurn(u);
  assert.equal(u.groundEggs, 0, 'ураган унёс');
});

test('ход игрока по шагам (11-й круг): птица сначала садится, потом склёвывает гусеницу — отдельные кадры', () => {
  let s = blank({ trunk: 3, turn: 5 });
  const [b] = addBranch(s, 1, 'L', 1);
  ent(s, 'caterpillarGreen', row(s, 1).id, { hungry: true });
  const id = hand(s, 'bird');
  const frames = [];
  setTracer((st) => frames.push(structuredClone(st.ents)));
  try {
    s = applyAction(s, { type: 'play', card: id, target: { cell: b.id } });
  } finally {
    setTracer(null);
  }
  const has = (ents, type) => Object.values(ents).some((e) => e.type === type);
  assert.ok(frames.some((f) => has(f, 'bird') && has(f, 'caterpillarGreen')), 'есть кадр: птица уже сидит, гусеница ещё жива');
  assert.equal(ofType(s, 'caterpillarGreen').length, 0);
});

// ---------------------------------------------------------------- 13-й круг (16.12.2026)

test('13-й круг: колода бафов — пчёл 6, коры 6, дятлов 3, сов 2, червей 2', () => {
  const s = createGame('r13-deck');
  const n = (t) => Object.values(s.cards).filter((c) => c.deck === 'buff' && c.type === t).length;
  assert.deepEqual([n('bee'), n('bark'), n('woodpecker'), n('owl'), n('worm')], [6, 6, 3, 2, 2]);
  assert.equal(s.cfg.autumnBark, 2);
});

test('13-й круг: сова — только в свободное дупло, одна', () => {
  let s = blank({ trunk: 3 });
  const id = hand(s, 'owl');
  assert.equal(legalTargets(s, id).length, 0);
  assert.equal(noTargetReason(s, id), 'noHollow');
  s.trunk[1].hollow = { nuts: 0 };
  assert.deepEqual(legalTargets(s, id).map((x) => x.cell), [s.trunk[1].id]);
  ent(s, 'squirrel', s.trunk[1].id);
  assert.equal(legalTargets(s, id).length, 0, 'дупло занято белкой');
  assert.equal(noTargetReason(s, id), 'hollowsBusy');
});

test('13-й круг: сова сразу ловит ближайшего к корню вредителя, не пускает ворону и полёвку, улетает через 3 хода', () => {
  let s = blank({ trunk: 4 });
  s.trunk[2].hollow = { nuts: 0 };
  ent(s, 'beetle', s.trunk[0].id);
  const [lb] = addBranch(s, 4, 'L', 1);
  lb.leafTop = card(s, 'leaf'); lb.leafBottom = card(s, 'leaf'); // гусенице есть что есть
  ent(s, 'caterpillarGreen', lb.id);
  s = play(s, 'owl', { cell: s.trunk[2].id });
  const owl = ofType(s, 'owl')[0];
  assert.equal(owl.slot, 'hollow');
  assert.equal(ofType(s, 'beetle').length, 0, 'короед у корня съеден первым');
  assert.equal(ofType(s, 'caterpillarGreen').length, 1);
  nextDraw(s, 'crow');
  s = endTurn(s);
  assert.equal(ofType(s, 'caterpillarGreen').length, 0, 'на следующий ход — гусеница');
  assert.equal(events(s, 'owlEats').at(-1).what, 'caterpillarGreen');
  assert.equal(events(s, 'debuffBack').at(-1).why, 'owl');
  nextDraw(s, 'vole');
  s = endTurn(s);
  assert.equal(ofType(s, 'vole').length, 0);
  assert.equal(events(s, 'debuffBack').at(-1).why, 'owl');
  s = endTurn(s);
  assert.equal(ofType(s, 'owl').length, 1, 'на 2-й ход после посадки ещё на дереве');
  s = endTurn(s);
  assert.equal(ofType(s, 'owl').length, 0, 'улетела на 3-й ход после посадки');
  assert.equal(events(s, 'owlLeaves').length, 1);
});

test('13-й круг: черви у корня — на следующий ход ствол растёт на клетку больше, черви уходят', () => {
  let s = blank({ trunk: 3 });
  s = play(s, 'worm', { cell: 'root' });
  assert.equal(ofType(s, 'worm').length, 1);
  assert.equal(legalTargets(s, hand(s, 'worm')).length, 0, 'один клубок');
  nextDraw(s, 'trunk');
  nextDraw(s, 'trunk');
  s = endTurn(s);
  assert.equal(s.trunk.length, 5, 'обычный рост + черви');
  assert.equal(ofType(s, 'worm').length, 0);
  assert.equal(events(s, 'wormDone').length, 1);
});

test('13-й круг: полёвка и кукушка съедают червей и уходят', () => {
  for (const type of ['vole', 'cuckoo']) {
    let s = blank({ trunk: 3 });
    ent(s, 'worm', 'root', { born: 999 });
    nextDraw(s, type);
    s = endTurn(s);
    assert.equal(ofType(s, 'worm').length, 0, type);
    assert.equal(ofType(s, type).length, 0, type + ' ушла');
    assert.equal(events(s, 'wormsEaten').at(-1).what, type);
  }
});

test('дым (14-й круг): в прогнозе — действует с начала хода, −1 свет; трутовику и короеду дым не мешает (tree-v29)', () => {
  let s = blank({ trunk: 3, turn: 17 });
  addBranch(s, 1, 'L', 2);
  nextDraw(s, 'wildfire');
  s = endTurn(s);
  assert.equal(s.turn, 18);
  assert.equal(s.fx.smoke, true, 'дым с начала хода');
  nextDraw(s, 'fungus');
  s = endTurn(s);
  assert.equal(ofType(s, 'fungus').length, 1, 'трутовик сел в дым');
  nextDraw(s, 'crow');
  s = endTurn(s);
  if (s.fx.smoke) assert.equal(events(s, 'debuffBack').at(-1).why, 'smoke', 'остальных дым не пускает');
});

test('ворона (14-й круг): край ветки в листьях — срывает листья и улетает, ветка цела', () => {
  let s = blank({ trunk: 3, turn: 5 });
  const br = addBranch(s, 2, 'R', 2);
  const tip = br[br.length - 1];
  tip.leafTop = card(s, 'leaf');
  tip.leafBottom = card(s, 'leaf');
  nextDraw(s, 'crow');
  s = endTurn(s);
  assert.equal(s.trunk[1].R.length, 2, 'ветка цела');
  assert.equal(s.trunk[1].R[1].leafTop, null);
  assert.equal(s.trunk[1].R[1].leafBottom, null);
  assert.equal(events(s, 'crowTearsLeaves')[0].what, 'two');
  assert.equal(events(s, 'crowBreaks').length, 0);
});

test('прогноз вредителей (14-й круг, 16.12.2026): такой вредитель уже на дереве — карта уходит в колоду без замены', () => {
  let s = blank({ trunk: 5, turn: 5 });
  s.decks.debuff.length = 0;
  s.fc.debuffs = [card(s, 'beaver', 'sink'), card(s, 'beaver', 'sink')];
  s = endTurn(s);
  assert.equal(events(s, 'debuff').filter((e) => e.what === 'beaver').length, 1, 'пришёл один бобр');
  assert.equal(events(s, 'debuffSwap').length, 1, 'второй вернулся');
  assert.ok(s.decks.debuff.length + s.fc.debuffs.length >= 1, 'карта не пропала');
});

test('свет (17.12.2026): сброшенная карта возвращает свою цену, не выше предела', () => {
  const price = { branch: 1, leaf: 0, bark: 1, grass: 1, bush: 3, flower: 1, bee: 1, hive: 1, nest: 1, bird: 3, woodpecker: 3, squirrel: 3, hedgehog: 3, anthill: 3, owl: 4, worm: 4 };
  const cfg = { sap: { start: 2, base: 4, perLeaf: 1, grow: 2, cap: 10, price } };
  let s = createGame('light-discard', { cfg });
  const id = s.hand.find((c) => price[s.cards[c].type] > 0);
  assert.ok(id, 'в руке есть платная карта');
  const p = price[s.cards[id].type];
  s.sap = 1;
  s = applyAction(s, { type: 'discard', card: id });
  assert.equal(s.sap, 1 + p);
  assert.equal(s.log.at(-1).light, p);
  let t = createGame('light-discard', { cfg });
  t.sap = 10;
  t = applyAction(t, { type: 'discard', card: id });
  assert.equal(t.sap, 10, 'выше предела не растёт');
  assert.equal(t.log.at(-1).light, undefined);
  let u = createGame('light-discard');
  const before = u.sap;
  u = applyAction(u, { type: 'discard', card: u.hand[0] });
  assert.equal(u.sap, before, 'без света — как раньше');
});

// ---------------------------------------------------------------- tree-v29 (22.12.2026)

const sapCfg = (s, extra = {}) => {
  s.cfg.sap = { start: 0, base: 0, perLeaf: 0, grow: 0, cap: 10, price: {}, ...extra };
  return s;
};

test('волк (tree-v29): воет и прогоняет птиц, а птицу в гнезде не трогает', () => {
  let s = blank({ trunk: 6, turn: 10 });
  s.moveBonus = -1;
  const [b2] = addBranch(s, 2, 'L', 1);
  const [b3] = addBranch(s, 3, 'R', 1);
  const nest = ent(s, 'nest', b2.id);
  ent(s, 'bird', b2.id, { in: nest.id });
  ent(s, 'bird', b3.id);
  nextDraw(s, 'wolf');
  s = endTurn(s);
  assert.equal(ofType(s, 'bird').length, 1, 'осталась птица в гнезде');
  assert.ok(ofType(s, 'bird')[0].in, 'та, что в гнезде');
  assert.equal(events(s, 'wolfHowls').at(-1).n, 1);
});

test('зима (tree-v29): свет за ход 3, а не 4', () => {
  let s = sapCfg(blank({ trunk: 3, turn: 24 }), { base: 4, winterBase: 3 });
  s.sap = 0;
  s = endTurn(s);
  assert.equal(s.turn, 25);
  assert.equal(s.sap, 3);
  let t = sapCfg(blank({ trunk: 3, turn: 10 }), { base: 4, winterBase: 3 });
  t.sap = 0;
  t = endTurn(t);
  assert.equal(t.sap, 4, 'летом 4');
});

test('тьма (tree-v29): дым −1 за ход, трутовик −1 за ход, гроза −2', () => {
  let s = sapCfg(blank({ trunk: 3, turn: 17 }));
  s.sap = 6;
  addBranch(s, 1, 'L', 2);
  nextDraw(s, 'wildfire');
  s = endTurn(s);
  assert.equal(s.fx.smoke, true);
  assert.ok(events(s, 'dark').some((e) => e.cause === 'smoke' && e.lost === 1), 'дым');
  let f = sapCfg(blank({ trunk: 3, turn: 5 }));
  f.sap = 6;
  ent(f, 'fungus', row(f, 1).id, { born: 5 });
  f = noDebuff(endTurn(f));
  assert.ok(events(f, 'dark').some((e) => e.cause === 'fungus' && e.lost === 1), 'трутовик');
  let l = sapCfg(blank({ trunk: 3, turn: 5 }));
  l.sap = 6;
  nextDraw(l, 'lightning');
  l = endTurn(l);
  assert.ok(events(l, 'dark').some((e) => e.cause === 'storm' && e.lost === 2), 'гроза');
});

// ---------------------------------------------------------------- tree-v33 (решения владельца 22.12.2026)

test('лиса (tree-v33): съедает полёвку и упавшие яйца, пугает ежа, прогоняет одного бобра — и уходит', () => {
  let s = blank({ trunk: 4, turn: 10 });
  s.moveBonus = -1;
  ent(s, 'vole', 'root');
  ent(s, 'hedgehog', 'root', { born: s.turn });
  ent(s, 'beaver', row(s, 1).id);
  ent(s, 'beaver', row(s, 1).id);
  s.groundEggs = 2;
  nextDraw(s, 'fox');
  s = endTurn(s);
  assert.equal(ofType(s, 'vole').length, 0, 'полёвку съела');
  assert.equal(ofType(s, 'hedgehog').length, 0, 'ёж убежал');
  assert.equal(ofType(s, 'beaver').length, 1, 'одного бобра прогнала');
  assert.equal(s.groundEggs, 0, 'яйца съела');
  assert.equal(ofType(s, 'fox').length, 0, 'лиса ушла');
  assert.equal(events(s, 'foxVisits')[0].n, 5, 'полёвка, 2 яйца, ёж, бобр');
  assert.deepEqual(events(s, 'foxEats').map((e) => e.what), ['vole', 'egg']);
  assert.equal(events(s, 'foxScaresHog').length, 1);
  assert.equal(events(s, 'foxChases').length, 1);
});

test('кабан (tree-v33): у корня съедает полёвку, упавшие яблоки и орехи, червей и траву — и уходит', () => {
  let s = blank({ trunk: 4, turn: 10 });
  s.moveBonus = -1;
  ent(s, 'vole', 'root');
  ent(s, 'worm', 'root');
  ent(s, 'bush', 'root', { eaten: 0 }); // куст есть — трава ждёт и не вырастает
  ent(s, 'grass', 'root');
  ent(s, 'applesFallen', 'root', { t: [s.turn, s.turn] });
  ent(s, 'nutsFallen', 'root', { n: 2 });
  nextDraw(s, 'boar');
  s = endTurn(s);
  for (const t of ['vole', 'worm', 'grass', 'applesFallen', 'nutsFallen', 'boar']) assert.equal(ofType(s, t).length, 0, t);
  assert.equal(ofType(s, 'bush').length, 1, 'куст кабан не трогает');
  const got = Object.fromEntries(events(s, 'boarEats').map((e) => [e.what, e.n]));
  assert.deepEqual(got, { vole: 1, applesFallen: 2, nutsFallen: 2, worm: 1, grass: 1 });
});

test('кукушка (tree-v33): нет пустого гнезда и дупла — крадёт яйцо из гнезда и улетает', () => {
  let s = blank({ trunk: 4, turn: 3 });
  s.moveBonus = -1;
  const [b] = addBranch(s, 2, 'L', 1);
  const nest = ent(s, 'nest', b.id, { laid: true });
  ent(s, 'egg', b.id, { in: nest.id, born: 999 });
  nextDraw(s, 'cuckoo');
  s = endTurn(s);
  assert.equal(ofType(s, 'egg').length, 0, 'яйцо украдено');
  assert.equal(ofType(s, 'cuckoo').length, 0, 'кукушка улетела');
  assert.equal(events(s, 'cuckooStealsEgg').length, 1);
});
