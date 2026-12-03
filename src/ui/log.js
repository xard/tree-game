// Журнал событий: ходы сверху вниз от нового к старому, внутри хода — по порядку,
// разбит на части хода. У каждой строки — иконка, место на дереве и пометка «плохо/хорошо».

import { STRINGS, eventText, fmt } from '../i18n.js';
import { seasonOf } from '../engine/cards.js';
import { spriteCanvas, CARD_ICON } from './render.js';

const PESTS = new Set(['beaver', 'beetle', 'caterpillarGreen', 'caterpillarBlack']);

// иконка строки по типу события (если не задана — по тому, «что» в событии)
const ICON = {
  grow: 'cardTrunk', trunkLost: 'cardTrunk', gameOver: 'cardTrunk', branchCellLost: 'branch', branchShield: 'branch',
  leafShield: 'leafTop', barkShield: 'cardBark', reshuffle: 'cardBack', autumnOver: 'smoke', frozen: 'rain',
  extraMoves: 'sun', burn: 'fire', fireStarts: 'fire', fireBranches: 'fire', fireOut: 'rain', eggLaid: 'egg',
  chickHatched: 'chick', bushGrown: 'bush', hiveExpired: 'hive', beeAppears: 'bee', birdHatched: 'bird',
  birdLost: 'bird', nestBuilt: 'nest', birdEats: 'bird', woodpeckerEats: 'woodpecker', pollinate: 'bee',
  hiveAppears: 'hive', snakeEatsEgg: 'snake', snakeBites: 'snake', eagleRepels: 'eagle', snakeRests: 'snake',
  beaverScared: 'beaver', beaverEatsBush: 'beaver', beaverGnaws: 'beaver', beetleEats: 'beetle', metamorph: 'butterfly',
  butterflyPollinates: 'butterfly', bearLeaves: 'bear', bearKilled: 'snake', bearEatsHoney: 'bear', bearSweeps: 'bear',
  eagleLeaves: 'eagle', redEggLaid: 'redEgg', chickReplacesEgg: 'chick', chickTakesNest: 'chick', chickGrows: 'cuckoo',
  squirrelRepelled: 'squirrel', hollowMade: 'woodpecker', woodpeckerLeaves: 'woodpecker', nut: 'nut', nutsFall: 'nut',
  eagleTakes: 'eagle', eagleGuards: 'eagle', cuckooKicksEgg: 'cuckoo', cuckooTakesNest: 'cuckoo',
  lightningBranch: 'lightning', barkStripped: 'lightning', sunPrune: 'sun',
};
const CAUSE_ICON = {
  thunder: 'lightning', wind: 'wind', downpour: 'rain', fire: 'fire', lightning: 'lightning', sun: 'sun', bear: 'bear',
  beaver: 'beaver', beetle: 'beetle', caterpillarGreen: 'caterpillarGreen', caterpillarBlack: 'caterpillarBlack',
};

const GOOD = new Set([
  'grow', 'barkShield', 'leafShield', 'branchShield', 'beaverScared', 'birdEats', 'woodpeckerEats', 'eagleRepels',
  'fireOut', 'debuffBack', 'bushGrown', 'birdHatched', 'nestBuilt', 'hiveAppears', 'beeAppears', 'pollinate', 'eggLaid',
  'metamorph', 'butterflyPollinates', 'bearLeaves', 'bearKilled', 'eagleGuards', 'nut', 'nutsFall', 'hollowMade',
]);
const BAD = new Set([
  'trunkLost', 'branchCellLost', 'burn', 'fireStarts', 'fireBranches', 'lightningBranch', 'barkStripped', 'hungryBites',
  'beaverGnaws', 'beaverEatsBush', 'beetleEats', 'caterpillarEats', 'snakeEatsEgg', 'bearSweeps', 'bearEatsHoney',
  'redEggLaid', 'cuckooKicksEgg', 'cuckooTakesNest', 'chickReplacesEgg', 'chickTakesNest', 'chickGrows',
  'squirrelRepelled', 'birdLost', 'sunPrune', 'hiveExpired',
]);
// причины ухода, которые показываются сводной строкой «кто ушёл»
const MASS = new Set([
  'thunder', 'wind', 'downpour', 'fire', 'lightning', 'sun', 'bear', 'beaver', 'beetle', 'caterpillarGreen',
  'caterpillarBlack', 'nothingToEat', 'noBark', 'noTrunk', 'noFlowers', 'lost',
]);
// погода, после которой надо сказать, если никого не задело
const SWEEP_WEATHER = new Set(['lightning:spring', 'wind:winter']);
const PH_HEAD = new Set(['player', 'creatures', 'debuff', 'weather', 'end']);

export function placeText(S, pos) {
  if (!pos) return '';
  if (pos.kind === 'trunk') return fmt(S.pos.trunk, pos);
  if (pos.kind === 'branch') return fmt(S.pos[`branch${pos.side}`], pos) + (pos.k ? fmt(S.pos.far, { n: pos.k + 1 }) : '');
  return S.pos[pos.kind] || '';
}

function tone(e) {
  if (e.type === 'gameOver') return e.result === 'win' ? 'good' : 'bad';
  if (e.type === 'snakeBites') return PESTS.has(e.what) ? 'good' : 'bad';
  if (e.type === 'eagleTakes') return e.what === 'bird' ? 'bad' : 'good';
  if (e.type === 'debuff') return e.placed ? 'bad' : '';
  if (GOOD.has(e.type)) return 'good';
  if (BAD.has(e.type)) return 'bad';
  return '';
}

function iconOf(e) {
  if (ICON[e.type]) return ICON[e.type];
  if (e.what) return CARD_ICON[e.what] || e.what;
  return null;
}

// Разбор журнала в ходы → части → строки.
export function buildLog(game, lang, maxTurns = 12) {
  const S = STRINGS[lang];
  const N = (t) => S.names[t] || t;
  const from = Math.max(1, game.turn - maxTurns + 1);
  const turns = [];
  let T = null;
  let sec = null;
  const newSec = (ph) => {
    sec = { ph, lines: [], mass: new Map(), weatherKey: null };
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
            push({ deal: true, names: [], text: '' });
            l = sec.lines[sec.lines.length - 1];
          }
          l.icons.push(CARD_ICON[e.what] || e.what);
          l.names.push(N(e.what));
          l.text = `${S.phases.deal}: ${l.names.join(', ')}`;
          continue;
        }
        break;
      case 'removed': {
        if (!MASS.has(e.cause)) continue;
        let l = sec.mass.get(e.cause);
        if (!l) {
          push({ icons: [CAUSE_ICON[e.cause] || e.what], cause: e.cause, items: new Map(), sub: sec.ph === 'weather' });
          l = sec.lines[sec.lines.length - 1];
          sec.mass.set(e.cause, l);
        }
        l.items.set(e.what, (l.items.get(e.what) || 0) + 1);
        const friendly = [...l.items.keys()].some((w) => !PESTS.has(w));
        const pests = [...l.items.keys()].some((w) => PESTS.has(w));
        l.tone = friendly && !pests ? 'bad' : pests && !friendly ? 'good' : '';
        l.text = fmt(S.causeLine[e.cause], {
          list: [...l.items].map(([w, n]) => N(w) + (n > 1 ? ` ×${n}` : '')).join(', '),
        });
        continue;
      }
      case 'hungryArrives':
        continue; // объяснено в строке дебафа
      case 'growBlocked':
        if (e.why === 'fire') {
          push({ icons: ['fire'], text: S.blockedFire, tone: 'bad' });
        } else {
          push({ icons: ['lock'], text: S.blockedBy, tone: 'bad' });
          const groups = new Map(); // одинаковые вредители на одном месте — «Бобр ×4»
          for (const p of e.pests || []) {
            const doing = p.hungry ? S.pestDoing.hungry : p.bush ? S.pestDoing.beaverBush : S.pestDoing[p.what];
            const place = p.pos ? placeText(S, p.pos) : '';
            const key = `${p.what}|${doing}|${place}`;
            if (groups.has(key)) groups.get(key).n++;
            else groups.set(key, { what: p.what, doing, place, n: 1 });
          }
          for (const g of groups.values()) {
            const name = N(g.what) + (g.n > 1 ? ` ×${g.n}` : '');
            push({ icons: [g.what], text: `${name} — ${g.doing}`, where: g.place ? [g.place] : [], sub: true, tone: 'bad', pest: true });
          }
        }
        continue;
      case 'debuff': {
        push({ icons: [e.what], text: fmt(S.ev.debuff, { what: N(e.what) }), where, tone: tone(e), head: true });
        if (e.placed) {
          let t = e.hungry ? S.debuffDo.hungry : S.debuffDo[e.what] || '';
          if (PESTS.has(e.what)) t += ` ${S.debuffDo.noGrow}`;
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
  // «никого не задело» после грома и зимнего ветра
  for (const t of turns) {
    for (const s of t.secs) {
      if (s.weatherKey && SWEEP_WEATHER.has(s.weatherKey) && !s.mass.size) {
        s.lines.push({ icons: [], text: S.nobodyHit, where: [], tone: '', sub: true, n: 1, note: true });
      }
    }
  }
  // одинаковые строки подряд — одной строкой «×N»
  for (const t of turns) {
    for (const s of t.secs) {
      const out = [];
      for (const l of s.lines) {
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
function iconUrl(name) {
  if (urls.has(name)) return urls.get(name);
  const c = spriteCanvas(name);
  const u = c ? c.toDataURL() : null;
  urls.set(name, u);
  return u;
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
  box.innerHTML = '';
  const frag = document.createDocumentFragment();
  for (const t of turns) {
    const head = document.createElement('div');
    head.className = 'lt';
    head.textContent = `${S.turn} ${t.turn} · ${S.seasons[seasonOf(Math.min(t.turn, 32))]}`;
    frag.appendChild(head);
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
          const u = iconUrl(name);
          if (!u) continue;
          const img = document.createElement('img');
          img.src = u;
          img.alt = '';
          img.width = px;
          img.height = px;
          img.style.width = `${px}px`;
          img.style.height = `${px}px`;
          ic.appendChild(img);
        }
        row.appendChild(ic);
        const tx = document.createElement('span');
        tx.className = 'tx';
        tx.textContent = l.text + (l.n > 1 ? ` ×${l.n}` : '');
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
  box.appendChild(frag);
}
