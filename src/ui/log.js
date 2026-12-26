// Журнал событий: ходы сверху вниз от нового к старому, внутри хода — по порядку,
// разбит на части хода. У каждой строки — иконка, место на дереве и пометка «плохо/хорошо».

import { STRINGS, eventText, fmt, countPhrase } from '../i18n.js';
import { seasonOf, LIVING } from '../engine/cards.js';
import { spriteCanvas, CARD_ICON } from './render.js';

// вредители (их уход — хорошо); рост ствола держат только бобр и короед (8-й круг)
const PESTS = new Set(['beaver', 'beetle', 'caterpillarGreen', 'caterpillarBlack', 'vole', 'crow', 'mistletoe', 'leafBeetle', 'fungus']);
const NO_GROW = new Set(['beaver', 'beetle', 'fungus', 'leafBeetle']); // tree-v29: и трутовик с листоедом
// в итоге хода «ушли» — вредители и опасные звери
const GONE = new Set([...PESTS, 'snake', 'bear', 'moose', 'cuckoo', 'chick', 'crowChick', 'eagleChick']);

// иконка строки по типу события (если не задана — по тому, «что» в событии)
const ICON = {
  grow: 'cardTrunk', trunkLost: 'cardTrunk', gameOver: 'cardTrunk', branchCellLost: 'branch', branchShield: 'branch',
  leafShield: 'leafTop', barkShield: 'cardBark', reshuffle: 'cardBack', autumnOver: 'smoke', frozen: 'rain',
  extraMoves: 'sun', burn: 'fire', barkBurnt: 'fire', fireStarts: 'fire', fireBranches: 'fire', fireOut: 'rain', eggLaid: 'egg',
  chickHatched: 'chick', bushGrown: 'bush', hiveExpired: 'hive', beeAppears: 'bee', birdHatched: 'bird',
  birdLost: 'bird', nestBuilt: 'nest', birdEats: 'bird', woodpeckerEats: 'woodpecker', pollinate: 'bee',
  hiveAppears: 'hive', snakeEatsEgg: 'snake', snakeBites: 'snake', eagleRepels: 'eagle', snakeRests: 'snake',
  mooseEatsBush: 'moose', bearAnthill: 'bear', squirrelEatsFungus: 'squirrel', squirrelLeaves: 'squirrel', beeScaresBush: 'bee', beeLeavesBush: 'bee',
  beaverScared: 'beaver', beaverEatsBush: 'beaver', beaverGnaws: 'beaver', beetleEats: 'beetle', metamorph: 'butterfly',
  butterflyPollinates: 'butterfly', bearLeaves: 'bear', hungryDone: null, bearKilled: 'snake', bearEatsHoney: 'bear', bearSweeps: 'bear',
  eagleLeaves: 'eagle', redEggLaid: 'redEgg', chickReplacesEgg: 'chick', chickTakesNest: 'chick', chickGrows: 'cuckoo',
  squirrelRepelled: 'squirrel', hollowMade: 'woodpecker', woodpeckerLeaves: 'woodpecker', nut: 'nut', nutsFall: 'nut',
  eagleTakes: 'eagle', eagleGuards: 'eagle', cuckooKicksEgg: 'cuckoo', cuckooTakesNest: 'cuckoo',
  lightningBranch: 'lightning', barkStripped: 'lightning', sunPrune: 'sun',
  hedgehogChases: 'hedgehog', snakeFed: 'snake', mooseTramples: 'moose', mooseBark: 'moose', mooseNuts: 'moose', mooseLeaves: 'moose',
  wolfChases: 'wolf', wolfHowls: 'wolf', hurricane: 'hurricane', hedgehogEats: 'hedgehog', hedgehogLeaves: 'hedgehog',
  anthillGone: 'anthill', birdScared: 'bird',
  fungusRots: 'fungus', fungusDies: 'fungus', mistletoeEatsLeaf: 'mistletoe', mistletoeCrawls: 'mistletoe',
  mistletoeDrying: 'mistletoeDry', mistletoeDries: 'mistletoeDry', voleEatsNuts: 'vole', voleGnaws: 'vole',
  crowSteals: 'crow', crowBreaks: 'crow', crowTearsLeaves: 'crow', debuffSwap: 'cardBack',
  eggFalls: 'egg', eggsWashed: 'egg',
  // 10-й круг
  crowTakesNest: 'crow', eagleTakesNest: 'eagle', cuckooTakesHollow: 'cuckoo', cuckooEatsNut: 'cuckoo',
  caterpillarLeaves: null, caterpillarToMistletoe: 'mistletoe', caterpillarEatsMistletoe: 'mistletoe', caterpillarHangs: null, cocoonForms: 'cocoon', nutsBlown: 'hurricane', bearBlown: 'bear', iceStarts: 'ice', lightningTop: 'lightning',
  thawNoGrow: 'sun',
  // 13-й круг
  owlEats: 'owl', owlLeaves: 'owl', wormDone: 'worm', wormsEaten: 'worm', wormsGone: 'worm',
  // tree-v29
  appleGrows: 'apple', appleFalls: 'appleFallen', applesRot: 'appleFallen', appleEaten: 'appleFallen', crowTakesApple: 'crow',
  applesBlown: 'appleFallen', bearHive: 'bear', beesScare: 'hive', leafBeetleEats: 'leafBeetle', leafBeetleLeaves: 'leafBeetle',
  butterflyDark: 'butterflyBlack', dark: 'smoke',
  // tree-v33
  foxVisits: 'fox', foxEats: 'fox', foxScaresHog: 'fox', foxChases: 'fox', boarDigs: 'boar', boarEats: 'boar', cuckooStealsEgg: 'cuckoo',
  // tree-v35: сила, закрытые карты, супер-дебафы
  force: 'drop', noForce: 'drop', flooded: 'log', driven: null, reveal: null,
  bossCome: null, bossWood: 'beaver', damBuilt: 'dam3', pond: 'dam3', bossDistracted: 'beaver', crowsTake: 'crow', bossFed: 'bossBear',
  bossHive: 'bossBear', bossDig: 'bossBear', bossBark: 'bossBear', bossBreak: 'bossBear',
  bossScared: null, bossDone: null, bossHungry: null, bossFull: null,
};
// супер-дебаф в событии — своей картинкой
const BOSS_ICON = { beavers: 'beaver', crows: 'crow', bear: 'bossBear' };
const CAUSE_ICON = {
  thunder: 'lightning', wind: 'wind', downpour: 'rain', fire: 'fire', lightning: 'lightning', sun: 'sun', bear: 'bear',
  beaver: 'beaver', beetle: 'beetle', caterpillarGreen: 'caterpillarGreen', caterpillarBlack: 'caterpillarBlack',
  wolf: 'wolf', fox: 'fox', foxScare: 'fox', foxChase: 'fox', boar: 'boar', cuckooSteal: 'cuckoo', scared: 'snake', ants: 'anthill', anthill: 'anthill', crow: 'crow', mistletoe: 'mistletoeDry', fungus: 'fungus', bees: 'hive', leafBeetle: 'leafBeetle',
  beavers: 'beaver', crows: 'crow', flood: 'dam3', driven: 'drop',
};

const GOOD = new Set([
  'squirrelEatsFungus', 'beeScaresBush', 'bearAnthill', 'foxChases',
  'grow', 'barkShield', 'leafShield', 'branchShield', 'beaverScared', 'birdEats', 'woodpeckerEats', 'eagleRepels',
  'fireOut', 'debuffBack', 'bushGrown', 'birdHatched', 'nestBuilt', 'hiveAppears', 'beeAppears', 'pollinate', 'eggLaid',
  'metamorph', 'butterflyOut', 'butterflyOutFull', 'butterflyPollinates', 'bearLeaves', 'hungryDone', 'bearKilled', 'eagleGuards', 'nut', 'nutsFall', 'hollowMade',
  'wolfChases', 'hedgehogEats', 'hedgehogChases', 'snakeFed', 'mooseLeaves', 'fungusDies',
  'eggFalls', 'eggsGone', 'eggsStay', 'eggIdle', 'caterpillarLeaves', 'bearBlown', 'iceStarts', 'owlEats',
  'appleGrows', 'appleFalls', 'appleEaten', 'leafBeetleLeaves',
  'force', 'driven', 'bossFed', 'bossScared', 'bossDone', 'bossHungry', 'bossFull',
]);
const BAD = new Set([
  'trunkLost', 'branchCellLost', 'burn', 'barkBurnt', 'fireStarts', 'fireBranches', 'lightningBranch', 'barkStripped', 'hungryBites',
  'beaverGnaws', 'beaverEatsBush', 'beetleEats', 'caterpillarEats', 'snakeEatsEgg', 'bearSweeps', 'bearEatsHoney',
  'redEggLaid', 'cuckooKicksEgg', 'cuckooTakesNest', 'chickReplacesEgg', 'chickTakesNest', 'chickGrows',
  'squirrelRepelled', 'birdLost', 'sunPrune', 'hiveExpired',
  'mooseBark', 'mooseNuts', 'mooseTramples', 'hurricane', 'mooseEatsBush',
  'fungusRots', 'mistletoeEatsLeaf', 'mistletoeDrying', 'mistletoeDries', 'voleGnaws', 'crowSteals', 'crowBreaks', 'crowTearsLeaves',
  'eggsWashed', 'crowTakesNest', 'eagleTakesNest', 'birdLaysEgg', 'chickOut', 'youngGrows', 'cuckooTakesHollow', 'cuckooEatsNut',
  'nutsBlown', 'lightningTop', 'thawNoGrow', 'wormsEaten', 'wormsGone',
  'foxScaresHog', 'cuckooStealsEgg',
  'applesRot', 'crowTakesApple', 'applesBlown', 'bearHive', 'beesScare', 'leafBeetleEats', 'butterflyDark', 'dark',
  'noForce', 'flooded', 'bossCome', 'bossWood', 'damBuilt', 'bossDistracted', 'crowsTake', 'bossHive', 'bossDig', 'bossBark', 'bossBreak',
]);
// причины ухода, которые показываются сводной строкой «кто ушёл»
const MASS = new Set([
  'thunder', 'wind', 'downpour', 'fire', 'lightning', 'sun', 'bear', 'beaver', 'beetle', 'caterpillarGreen',
  'caterpillarBlack', 'nothingToEat', 'noBark', 'noTrunk', 'noFlowers', 'lost', 'wolf', 'ants', 'anthill', 'flood',
]);
// эти причины называются сами по себе, даже если вещь ушла вместе с клеткой
const OWN_CAUSE = new Set(['thunder', 'wind', 'downpour', 'fire', 'lightning', 'sun']);
// погода, после которой надо сказать, если никого не задело
const SWEEP_WEATHER = new Set(['lightning:spring', 'wind:winter']);
const PH_HEAD = new Set(['player', 'boss', 'creatures', 'debuff', 'weather', 'end']);

export function placeText(S, pos) {
  if (!pos) return '';
  if (pos.kind === 'trunk') return fmt(S.pos.trunk, pos);
  if (pos.kind === 'branch') return fmt(S.pos[`branch${pos.side}`], pos) + (pos.k ? fmt(S.pos.far, { n: pos.k + 1 }) : '');
  return S.pos[pos.kind] || '';
}

function tone(e) {
  if (e.type === 'gameOver') return e.result === 'win' ? 'good' : 'bad';
  if (e.type === 'snakeBites') return PESTS.has(e.what) ? 'good' : 'bad';
  if (e.type === 'eagleTakes') return ['bird', 'woodpecker'].includes(e.what) ? 'bad' : 'good';
  if (e.type === 'debuff') return e.placed ? 'bad' : '';
  if (e.type === 'birdScared') return e.away ? 'bad' : '';
  if (e.type === 'hurricane') return e.n ? 'bad' : '';
  if (GOOD.has(e.type)) return 'good';
  if (BAD.has(e.type)) return 'bad';
  return '';
}

export function iconOf(e) {
  if (e.type === 'butterflyOut' || e.type === 'butterflyOutFull') return e.what === 'caterpillarBlack' ? 'butterflyBlack' : 'butterflyGreen';
  if (ICON[e.type]) return ICON[e.type];
  if (e.type.startsWith('boss') && BOSS_ICON[e.what]) return BOSS_ICON[e.what];
  if (e.type === 'hungryDone') return e.what;
  if (e.what) return CARD_ICON[e.what] || BOSS_ICON[e.what] || e.what;
  return null;
}

// Разбор журнала в ходы → части → строки.
// Игра — 32 хода, журнал показывает все (23.12.2026: раньше — только последние 12, и начало партии терялось).
export function buildLog(game, lang, maxTurns = 32) {
  const S = STRINGS[lang];
  const N = (t) => S.names[t] || t;
  // список «Птица, 2 пчелы»: первое слово с большой буквы, остальные — с маленькой
  const list = (pairs) =>
    pairs
      .map(([w, n], i) => {
        const t = countPhrase(lang, w, n);
        return i === 0 ? t[0].toUpperCase() + t.slice(1) : t[0].toLowerCase() + t.slice(1);
      })
      .join(', ');
  const from = Math.max(1, game.turn - maxTurns + 1);
  const turns = [];
  let T = null;
  let sec = null;
  const newSec = (ph) => {
    sec = { ph, lines: [], mass: new Map(), weatherKey: null, left: [] };
    T.secs.push(sec);
  };
  const push = (line) => sec.lines.push({ icons: [], where: [], tone: '', sub: false, n: 1, ...line });
  for (const e of game.log) {
    if (e.turn < from) continue;
    if (!T || T.turn !== e.turn) {
      T = { turn: e.turn, secs: [] };
      turns.push(T);
      sec = null;
    }
    const ph = e.ph || 'grow';
    if (!sec || sec.ph !== ph) newSec(ph);
    const where = e.pos ? [placeText(S, e.pos)] : [];
    switch (e.type) {
      case 'gain':
        if (e.why === 'deal') {
          let l = sec.lines.find((x) => x.deal);
          if (!l) {
            push({ deal: true, names: new Map(), text: '' });
            l = sec.lines[sec.lines.length - 1];
          }
          l.icons.push(CARD_ICON[e.what] || e.what);
          l.names.set(e.what, (l.names.get(e.what) || 0) + 1);
          l.text = `${S.phases.deal}: ${list([...l.names])}`;
          continue;
        }
        break;
      case 'removed': {
        if (e.via === 'eaten') continue; // съеденный куст — уже есть строка «бобр грызёт куст»
        const byVia = e.via && S.viaLine[e.via] && !OWN_CAUSE.has(e.cause);
        if (!byVia && !MASS.has(e.cause)) {
          if (LIVING.has(e.what)) sec.left.push(e);
          continue;
        }
        const key = byVia ? `via:${e.via}` : e.cause;
        let l = sec.mass.get(key);
        if (!l) {
          const icon = byVia ? (e.via === 'bush' ? 'bush' : e.via === 'branch' ? 'branch' : 'cardTrunk') : CAUSE_ICON[e.cause] || e.what;
          push({ icons: [icon], cause: key, items: new Map(), sub: sec.ph === 'weather' || byVia });
          l = sec.lines[sec.lines.length - 1];
          sec.mass.set(key, l);
        }
        l.items.set(e.what, (l.items.get(e.what) || 0) + 1);
        const friendly = [...l.items.keys()].some((w) => !PESTS.has(w));
        const pests = [...l.items.keys()].some((w) => PESTS.has(w));
        l.tone = friendly && !pests ? 'bad' : pests && !friendly ? 'good' : '';
        l.text = fmt(byVia ? S.viaLine[e.via] : S.causeLine[e.cause], { list: list([...l.items]) });
        continue;
      }
      case 'hungryArrives':
        continue; // объяснено в строке дебафа
      case 'growBlocked':
        if (e.why === 'fire') {
          push({ icons: ['fire'], text: S.blockedFire, tone: 'bad' });
        } else if (e.why === 'vole') {
          push({ icons: ['vole'], text: S.blockedVole, tone: 'bad', where: [S.pos.root] });
        } else {
          push({ icons: ['lock'], text: S.blockedBy, tone: 'bad' });
          const groups = new Map(); // одинаковые вредители на одном месте — «3 бобра — грызут ствол снизу»
          for (const p of e.pests || []) {
            const job = p.hungry ? 'hungry' : p.bush ? 'beaverBush' : p.what;
            const place = p.pos ? placeText(S, p.pos) : '';
            const key = `${p.what}|${job}|${place}`;
            if (groups.has(key)) groups.get(key).n++;
            else groups.set(key, { what: p.what, job, place, n: 1 });
          }
          for (const g of groups.values()) {
            const doing = g.n > 1 ? S.pestDoingMany[g.job] : S.pestDoing[g.job];
            push({ icons: [g.what], text: `${list([[g.what, g.n]])} — ${doing}`, where: g.place ? [g.place] : [], sub: true, tone: 'bad', pest: true });
          }
        }
        continue;
      case 'debuff': {
        push({ icons: [e.what], text: fmt(S.ev.debuff, { what: N(e.what) }), where, tone: tone(e), head: true });
        if (e.placed) {
          let t = e.hungry ? S.debuffDo.hungry : S.debuffDo[e.what] || '';
          if (NO_GROW.has(e.what)) t += ` ${S.debuffDo.noGrow}`;
          push({ icons: [], text: t, sub: true, note: true });
        }
        continue;
      }
      case 'weather':
        sec.weatherKey = `${e.what}:${e.season}`;
        break;
      default:
        break;
    }
    const text = eventText(lang, e);
    if (!text) continue;
    const ic = iconOf(e);
    const sub = (sec.ph === 'debuff' || sec.ph === 'weather') && e.type !== 'weather' && e.type !== 'debuff';
    push({ icons: ic ? [ic] : [], text, where, tone: tone(e), sub, kind: e.type });
  }
  // итог хода: ствол до → после, клетки веток, кто из вредителей пришёл и ушёл
  const sums = new Map(turns.map((t) => [t.turn, { grow: 0, lost: 0, br: 0, came: new Map(), gone: new Map() }]));
  for (const e of game.log) {
    const m = sums.get(e.turn);
    if (!m) continue;
    if (e.type === 'grow') m.grow++;
    else if (e.type === 'trunkLost') m.lost++;
    else if (e.type === 'branchPlaced') m.br++;
    else if (e.type === 'branchCellLost') m.br--;
    else if (e.type === 'debuff' && e.placed) m.came.set(e.what, (m.came.get(e.what) || 0) + 1);
    else if (e.type === 'removed' && GONE.has(e.what)) {
      // почему ушёл: причина ухода (решение владельца 18.12.2026 — «пришёл бобр и ушёл, не понял почему»)
      const why = e.via ? S.goneWhy[`with:${e.via}`] : S.goneWhy[e.cause];
      const k = `${e.what}|${why || ''}`;
      const g = m.gone.get(k) || { what: e.what, why: why || '', n: 0 };
      g.n++;
      m.gone.set(k, g);
    }
  }
  let h = game.trunk.length;
  const low = (pairs) => pairs.map(([w, n]) => countPhrase(lang, w, n).toLowerCase()).join(', ');
  for (let i = turns.length - 1; i >= 0; i--) {
    const m = sums.get(turns[i].turn);
    const b = h;
    const a = b - m.grow + m.lost;
    h = a;
    const both = m.grow && m.lost ? ` (+${m.grow}, −${m.lost})` : '';
    const parts = [fmt(a === b && !both ? S.sum.same : S.sum.trunk, { a, b }) + both];
    if (m.br) parts.push(fmt(S.sum.branches, { d: m.br > 0 ? `+${m.br}` : `−${-m.br}` }));
    if (m.came.size) parts.push(fmt(S.sum.came, { list: low([...m.came]) }));
    if (m.gone.size) parts.push(fmt(S.sum.gone, { list: [...m.gone.values()].map((g) => countPhrase(lang, g.what, g.n).toLowerCase() + (g.why ? ` (${g.why})` : '')).join(', ') }));
    turns[i].sum = { text: parts.join(' · '), tone: b > a ? 'good' : b < a ? 'bad' : '' };
  }
  // Кто ушёл, должен быть назван: если ни одна строка этой части хода не упоминает зверя — отдельная строка
  // «Ушёл с дерева: лось (на кусте пчела)» (владелец 23.12.2026: «лось пришёл, ушёл, а в истории ни слова»)
  for (const t of turns) {
    for (const s of t.secs) {
      for (const e of s.left) {
        if (s.lines.some((l) => !l.head && !l.note && namesIn(lang, l.text).has(e.what))) continue;
        const why = e.via ? S.goneWhy[`with:${e.via}`] : S.goneWhy[e.cause];
        const what = countPhrase(lang, e.what, 1).toLowerCase();
        s.lines.push({ icons: [CARD_ICON[e.what] || e.what], text: fmt(why ? S.ev.left : S.ev.leftNoWhy, { what, why }), where: [], tone: PESTS.has(e.what) ? 'good' : '', sub: s.ph === 'weather' || s.ph === 'debuff', n: 1 });
      }
    }
  }
  // «никого не задело» после грома и зимнего ветра
  for (const t of turns) {
    for (const s of t.secs) {
      if (s.weatherKey && SWEEP_WEATHER.has(s.weatherKey) && !s.mass.size) {
        s.lines.push({ icons: [], text: S.nobodyHit, where: [], tone: '', sub: true, n: 1, note: true });
      }
    }
  }
  // одинаковые строки подряд — одной строкой «… — 2 раза»
  for (const t of turns) {
    for (const s of t.secs) {
      const out = [];
      for (const l of s.lines) {
        // строки с общим текстом «Птицы снесли N яиц» собираются по всей части хода
        const far = S.ev[`${l.kind}:many`] ? out.find((x) => x.kind === l.kind && x.text === l.text) : null;
        if (far) {
          far.n++;
          for (const w of l.where) if (!far.where.includes(w)) far.where.push(w);
          continue;
        }
        const p = out[out.length - 1];
        if (p && !l.deal && !l.cause && !l.pest && p.text === l.text && p.sub === l.sub && p.tone === l.tone && p.icons.join() === l.icons.join()) {
          p.n++;
          for (const w of l.where) if (!p.where.includes(w)) p.where.push(w);
        } else out.push(l);
      }
      s.lines = out;
    }
  }
  return turns;
}

// --- DOM

const urls = new Map();
const turnNodes = new Map(); // готовые строки хода: прошлые ходы не меняются — незачем собирать их заново
export function clearIconCache() {
  urls.clear();
  turnNodes.clear();
}
function iconUrl(name) {
  if (urls.has(name)) return urls.get(name);
  const c = spriteCanvas(name);
  const u = c ? c.toDataURL() : null;
  urls.set(name, u);
  return u;
}

// картинка карты и картинка на дереве — одно и то же для пропуска повторов
const SAME_ICON = { cardBranch: 'branch', cardLeaf: 'leafTop', leafBottom: 'leafTop', mistletoeDry: 'mistletoe' };

// значки прямо в тексте: перед названием существа или предмета — его картинка
const wordRe = new Map();
function iconWordsOf(lang) {
  if (wordRe.has(lang)) return wordRe.get(lang);
  const S = STRINGS[lang];
  const map = new Map();
  for (const [sprite, list] of Object.entries(S.iconWords || {})) {
    for (const w of list.split(list.includes('|') ? '|' : ' ')) map.set(w.toLowerCase(), sprite);
  }
  const alts = [...map.keys()].sort((x, y) => y.length - x.length).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const r = { map, re: new RegExp(`(?<![\\p{L}])(${alts.join('|')})(?![\\p{L}])`, 'giu') };
  wordRe.set(lang, r);
  return r;
}

// какие существа и предметы названы в тексте
function namesIn(lang, text) {
  const { map, re } = iconWordsOf(lang);
  return new Set([...(text || '').matchAll(re)].map((m) => map.get(m[1].toLowerCase())));
}

export function iconImg(name, px, cls) {
  const u = iconUrl(name);
  if (!u) return null;
  const img = document.createElement('img');
  img.src = u;
  img.alt = '';
  if (cls) img.className = cls;
  img.width = px;
  img.height = px;
  img.style.width = `${px}px`;
  img.style.height = `${px}px`;
  return img;
}

// текст со значками; skip — картинки, которые уже стоят в начале строки
export function richText(parent, text, lang, skip = [], px = iconSize()) {
  const { map, re } = iconWordsOf(lang);
  const seen = new Set(skip.map((x) => SAME_ICON[x] || x));
  let at = 0;
  re.lastIndex = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const sprite = map.get(m[1].toLowerCase());
    if (!sprite || seen.has(sprite)) continue;
    seen.add(sprite);
    if (m.index > at) parent.appendChild(document.createTextNode(text.slice(at, m.index)));
    const img = iconImg(sprite, px, 'ii');
    if (img) parent.appendChild(img);
    parent.appendChild(document.createTextNode(m[1]));
    at = m.index + m[1].length;
  }
  if (at < text.length) parent.appendChild(document.createTextNode(text.slice(at)));
}

function iconSize() {
  // целый масштаб в физических пикселях — иконка остаётся чёткой
  const dpr = window.devicePixelRatio || 1;
  const k = Math.max(1, Math.round((16 * dpr) / 16));
  return (16 * k) / dpr;
}

export function renderLogInto(box, game, lang) {
  const S = STRINGS[lang];
  const turns = buildLog(game, lang).reverse();
  const px = iconSize();
  const all = [];
  for (const t of turns) {
    const key = JSON.stringify([lang, px, t], (k, v) => (v instanceof Map ? [...v] : v));
    const had = turnNodes.get(t.turn);
    if (had && had.key === key) {
      all.push(had.el);
      continue;
    }
    const frag = document.createElement('div');
    turnNodes.set(t.turn, { key, el: frag });
    all.push(frag);
    const head = document.createElement('div');
    head.className = 'lt';
    head.textContent = `${S.turn} ${t.turn} · ${S.seasons[seasonOf(Math.min(t.turn, 32))]}`;
    frag.appendChild(head);
    if (t.sum) {
      const row = document.createElement('div');
      row.className = `ln sum${t.sum.tone ? ` ${t.sum.tone}` : ''}`;
      const tx = document.createElement('span');
      tx.className = 'tx';
      richText(tx, t.sum.text, lang, [], px);
      row.appendChild(tx);
      frag.appendChild(row);
    }
    for (const s of t.secs) {
      if (!s.lines.length) continue;
      if (PH_HEAD.has(s.ph)) {
        const h = document.createElement('div');
        h.className = 'lh';
        h.textContent = S.phases[s.ph];
        frag.appendChild(h);
      }
      for (const l of s.lines) {
        const row = document.createElement('div');
        row.className = `ln${l.tone ? ` ${l.tone}` : ''}${l.sub ? ' sub' : ''}${l.note ? ' note' : ''}`;
        const ic = document.createElement('span');
        ic.className = 'ic';
        for (const name of l.icons) {
          const img = iconImg(name, px);
          if (img) ic.appendChild(img);
        }
        row.appendChild(ic);
        const tx = document.createElement('span');
        tx.className = 'tx';
        const many = l.n > 1 && STRINGS[lang].ev[`${l.kind}:many`];
        const text = many ? fmt(many, { eggs: countPhrase(lang, 'egg', l.n), n: l.n }) : l.text + (l.n > 1 ? ` — ${countPhrase(lang, 'times', l.n)}` : '');
        richText(tx, text, lang, l.icons, px);
        if (l.where.length) {
          const w = document.createElement('span');
          w.className = 'wh';
          w.textContent = ` · ${l.where.join('; ')}`;
          tx.appendChild(w);
        }
        row.appendChild(tx);
        frag.appendChild(row);
      }
    }
  }
  box.replaceChildren(...all);
}
