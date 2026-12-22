// Помощники для тестов: собирают изолированное поле, где ничего не тянется само.
import { createGame, applyAction } from '../src/engine/engine.js';

// Партия с пустыми колодами: рост, раздача, дебаф и погода пропускаются.
export function blank({ trunk = 3, turn = 5 } = {}) {
  const s = createGame('test');
  for (const d of Object.keys(s.decks)) {
    s.decks[d] = [];
    s.discard[d] = [];
  }
  // Тестовые карты по умолчанию возвращаются в «сток», который никто не тянет,
  // иначе вернувшаяся в колоду карта тут же вытягивалась бы снова.
  s.decks.sink = [];
  s.discard.sink = [];
  s.hand = [];
  s.trunk = [];
  s.ents = {};
  s.log = [];
  s.fc = { weather: null }; // прогноз пуст: погоду задаёт nextDraw
  s.turn = turn;
  for (let i = 0; i < trunk; i++) addTrunk(s);
  return s;
}

export function card(s, type, deck = 'sink') {
  const id = 'x' + ++s.cardSeq;
  s.cards[id] = { type, deck };
  return id;
}

function deckOf(type) {
  const map = {
    trunk: 'trunk', branch: 'branch', leaf: 'leaf',
    rain: 'weather', sun: 'weather', wind: 'weather', lightning: 'weather', wildfire: 'weather',
    snake: 'debuff', cuckoo: 'debuff', beaver: 'debuff', beetle: 'debuff',
    caterpillarGreen: 'debuff', caterpillarBlack: 'debuff', bear: 'debuff', eagle: 'debuff',
    moose: 'debuff', wolf: 'debuff', hurricane: 'debuff', fox: 'debuff', boar: 'debuff',
    vole: 'debuff', crow: 'debuff', mistletoe: 'debuff', leafBeetle: 'debuff', fungus: 'debuff',
  };
  return map[type] || 'buff';
}

export function addTrunk(s) {
  const t = { id: 't' + ++s.seq, card: card(s, 'trunk'), bark: null, hollow: null, L: [], R: [] };
  s.trunk.push(t);
  return t;
}

export function addBranch(s, row, side, len) {
  const t = s.trunk[row - 1];
  for (let k = 0; k < len; k++) {
    t[side].push({ id: 'b' + ++s.seq, card: card(s, 'branch'), leafTop: null, leafBottom: null });
  }
  return t[side];
}

export function ent(s, type, at, extra = {}) {
  const id = 'e' + ++s.seq;
  s.ents[id] = { id, type, at, born: s.turn - 1, seq: s.seq, card: null, ...extra };
  return s.ents[id];
}

export function hand(s, type, deck = 'sink') {
  const id = card(s, type, deck);
  s.hand.push(id);
  return id;
}

export function play(s, type, target) {
  const id = hand(s, type);
  return applyAction(s, { type: 'play', card: id, target });
}

// Следующая карта колоды — заданного типа.
export function nextDraw(s, type) {
  const id = card(s, type, 'sink');
  // 14-й круг: вредители этого хода уже вытянуты в прогноз — подложенный вредитель идёт прямо в прогноз
  // (в тихие ходы прогноза нет — карта ложится в колоду); колода тянется с конца — подложенный последним приходит первым
  if (deckOf(type) === 'debuff' && s.cfg.pestForecast && s.phase === 'player' && s.turn > s.cfg.calmTurns) {
    s.fc = s.fc || { weather: null };
    (s.fc.debuffs ||= []).unshift(id);
  } else s.decks[deckOf(type)].push(id);
  return id;
}

export function endTurn(s) {
  return applyAction(s, { type: 'end' });
}

export function ofType(s, type) {
  return Object.values(s.ents).filter((e) => e.type === type);
}

export function events(s, type) {
  return s.log.filter((e) => e.type === type);
}

export function row(s, n) {
  return s.trunk[n - 1];
}
