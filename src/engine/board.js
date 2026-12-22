// Геометрия дерева и запросы к полю. Чистые функции чтения, без изменений state.
//
// Клетки адресуются стабильными id: ствол 't#', ветка 'b#', 'root' (корень), 'bush' (куст на корне).
// state.trunk — массив клеток ствола снизу вверх (индекс 0 = T1), у каждой — ветки L и R.
// Когда клетка ствола теряется, она вырезается из массива — всё выше «проседает» (Q-4).

import { LIVING, BRANCH_LEN } from './cards.js';

export function locate(s, cellId) {
  if (cellId === 'root' || cellId === 'bush') return { kind: cellId, row: 0, x: 0, node: 'root' };
  for (let i = 0; i < s.trunk.length; i++) {
    const t = s.trunk[i];
    if (t.id === cellId) return { kind: 'trunk', i, row: i + 1, x: 0, node: cellId };
    for (const side of ['L', 'R']) {
      const k = t[side].findIndex((b) => b.id === cellId);
      if (k >= 0) {
        return { kind: 'branch', i, side, k, row: i + 1, x: side === 'L' ? -(k + 1) : k + 1, node: cellId };
      }
    }
  }
  return null;
}

export function branchCell(s, cellId) {
  const loc = locate(s, cellId);
  return loc && loc.kind === 'branch' ? s.trunk[loc.i][loc.side][loc.k] : null;
}

export function trunkCell(s, cellId) {
  return s.trunk.find((t) => t.id === cellId) || null;
}

export function allBranchCells(s) {
  const out = [];
  for (const t of s.trunk) for (const side of ['L', 'R']) for (const b of t[side]) out.push(b);
  return out;
}

export function branchCount(s) {
  let n = 0;
  for (const t of s.trunk) n += (t.L.length > 0) + (t.R.length > 0);
  return n;
}

export function isFull(branch) {
  return branch.length >= BRANCH_LEN;
}

// Соседи по графу дерева (раздел 3.5). Куст стоит на корне — это тот же узел.
function neighbors(s, node) {
  if (node === 'root') return s.trunk.length ? [s.trunk[0].id] : [];
  const loc = locate(s, node);
  if (!loc) return [];
  const out = [];
  if (loc.kind === 'trunk') {
    out.push(loc.i === 0 ? 'root' : s.trunk[loc.i - 1].id);
    if (loc.i + 1 < s.trunk.length) out.push(s.trunk[loc.i + 1].id);
    const t = s.trunk[loc.i];
    if (t.L.length) out.push(t.L[0].id);
    if (t.R.length) out.push(t.R[0].id);
  } else {
    const br = s.trunk[loc.i][loc.side];
    out.push(loc.k === 0 ? s.trunk[loc.i].id : br[loc.k - 1].id);
    if (loc.k + 1 < br.length) out.push(br[loc.k + 1].id);
  }
  return out;
}

export function nodeOf(cellId) {
  return cellId === 'bush' ? 'root' : cellId;
}

// BFS: расстояния и родители от узла from.
export function bfs(s, from) {
  const start = nodeOf(from);
  const dist = new Map([[start, 0]]);
  const parent = new Map();
  const queue = [start];
  while (queue.length) {
    const cur = queue.shift();
    for (const nb of neighbors(s, cur)) {
      if (!dist.has(nb)) {
        dist.set(nb, dist.get(cur) + 1);
        parent.set(nb, cur);
        queue.push(nb);
      }
    }
  }
  return { dist, parent };
}

// Ключ сортировки тай-брейка (Q-10): ниже → левее → ближе к стволу.
export function tieKey(s, cellId) {
  const loc = locate(s, cellId);
  if (!loc) return [99, 9, 9];
  const sideRank = loc.x < 0 ? 0 : loc.x === 0 ? 1 : 2;
  return [loc.row, sideRank, Math.abs(loc.x)];
}

function cmpKeys(a, b) {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

// Ближайший из кандидатов (кандидаты — объекты с полем cell либо строки-id).
export function nearest(s, from, candidates, cellOf = (c) => c) {
  if (!candidates.length) return null;
  const { dist } = bfs(s, from);
  let best = null;
  let bestKey = null;
  for (const c of candidates) {
    const cell = cellOf(c);
    const d = dist.get(nodeOf(cell));
    if (d === undefined) continue;
    const key = [d, ...tieKey(s, cell)];
    if (!best || cmpKeys(key, bestKey) < 0) {
      best = c;
      bestKey = key;
    }
  }
  return best;
}

// Самый нижний по правилу тай-брейка (без расстояния).
export function lowest(s, candidates, cellOf = (c) => c, extra = () => 0) {
  let best = null;
  let bestKey = null;
  for (const c of candidates) {
    const key = [...tieKey(s, cellOf(c)), extra(c)];
    if (!best || cmpKeys(key, bestKey) < 0) {
      best = c;
      bestKey = key;
    }
  }
  return best;
}

// Следующий шаг по кратчайшему пути из from к to.
export function stepToward(s, from, to) {
  const start = nodeOf(from);
  const goal = nodeOf(to);
  if (start === goal) return start;
  const { parent } = bfs(s, start);
  if (!parent.has(goal)) return start;
  let cur = goal;
  while (parent.get(cur) !== start) cur = parent.get(cur);
  return cur;
}

// --- Сущности ---

export function ents(s) {
  return Object.values(s.ents);
}

export function entsOfType(s, ...types) {
  return ents(s).filter((e) => types.includes(e.type));
}

export function livingEnts(s) {
  return ents(s).filter((e) => LIVING.has(e.type));
}

export function entsAt(s, cellId) {
  const node = nodeOf(cellId);
  return ents(s).filter((e) => nodeOf(e.at) === node);
}

// Объект клетки ветки (гнездо / цветок / улей), не вложенный в другой объект.
export function cellObject(s, cellId) {
  return ents(s).find((e) => e.at === cellId && !e.in && ['nest', 'flower', 'hive', 'apple'].includes(e.type)) || null;
}

// Существо, занимающее клетку ветки «само по себе» (не в своём объекте и не на листе).
export function cellCreature(s, cellId) {
  return ents(s).find((e) => e.at === cellId && LIVING.has(e.type) && !e.in && !e.slot) || null;
}

export function contents(s, objId) {
  return ents(s).filter((e) => e.in === objId);
}

export function occupantOf(s, objId) {
  return contents(s, objId).find((e) => LIVING.has(e.type)) || null;
}

// Q-9а: на клетке ветки строго одно — либо объект, либо существо.
export function isEmptyBranchCell(s, cellId) {
  return !cellObject(s, cellId) && !cellCreature(s, cellId);
}

export function bush(s) {
  return ents(s).find((e) => e.type === 'bush') || null;
}

export function bushFlowers(s) {
  return ents(s).filter((e) => e.type === 'flower' && e.at === 'bush');
}

export function hasActiveHive(s) {
  return ents(s).some((e) => e.type === 'hive' && (e.born < s.turn || e.active)); // улей от пчелы работает сразу (10-й круг)
}

export function eagleGuard(s) {
  return ents(s).some((e) => e.type === 'eagle' && e.guard);
}

export function leafCount(branch) {
  return branch.reduce((n, b) => n + (b.leafTop ? 1 : 0) + (b.leafBottom ? 1 : 0), 0);
}

export function allLeaves(s) {
  const out = [];
  for (const b of allBranchCells(s)) {
    if (b.leafBottom) out.push({ cell: b.id, slot: 'leafBottom' });
    if (b.leafTop) out.push({ cell: b.id, slot: 'leafTop' });
  }
  return out;
}
