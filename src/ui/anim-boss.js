// Движение супер-дебафов и капель силы (26.12.2026). Каждый идёт к тому, что ест или ломает, делает дело
// и возвращается на своё место: бобр валит ветку и несёт бревно к плотине, вороны уносят добычу,
// медведь ходит за едой. Пока зверь не дошёл, вещь остаётся на месте.

import { drawFacing, drawSprite, posRect, GROUND, LEAF_SEASON } from './render.js';
import { seasonOf } from '../engine/cards.js';
import { ease, lerp, clamp, chips, drawMover, leavePath } from './anim.js';

const LEAVE = new Set(['bossScared', 'bossDone', 'bossHungry', 'bossFull']);
const seg = (t, a, b) => clamp((t - a) / (b - a));

// Путь по точкам: доля k от всей длины → место и направление взгляда.
function along(pts, k) {
  const L = [];
  let sum = 0;
  for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); L.push(l); sum += l; }
  let w = clamp(k) * sum;
  for (let i = 0; i < L.length; i++) {
    if (w <= L[i] || i === L.length - 1) {
      const q = L[i] ? w / L[i] : 1;
      const dx = pts[i + 1].x - pts[i].x;
      return { x: lerp(pts[i].x, pts[i + 1].x, q), y: lerp(pts[i].y, pts[i + 1].y, q), dir: Math.abs(dx) > 1 ? Math.sign(dx) : 0 };
    }
    w -= L[i];
  }
  return { ...pts[0], dir: 0 };
}
const steps = (now, C) => -Math.abs(Math.sin(now / 90)) * C * 0.06;

function still(g, it, now) {
  drawFacing(g, it.sprite, it.x, it.y, it.size, 1, it.flip);
}
// съеденное уменьшается к середине
function shrink(g, it, k) {
  const sz = it.size * (1 - k * 0.9);
  if (k < 1) drawSprite(g, it.sprite, it.x + (it.size - sz) / 2, it.y + (it.size - sz), sz);
}

export function bossScene(step, d, C, W) {
  const evs = step.events;
  const has = (t) => evs.find((e) => e.type === t);
  const items = [...d.pp.values()].filter((x) => x.boss);
  const after = [...d.cp.values()].filter((x) => x.boss);
  const gone = evs.find((e) => LEAVE.has(e.type));
  const gy = (sz) => (GROUND + 1) * C - sz;
  const hide = new Set();

  if (has('bossCome')) return { hide, ms: 2400, te: (t) => clamp(t / 0.9), draw: () => {} };

  if (gone) {
    // уходят своим ходом; если прогнали — сначала прилетает тот, кто прогнал
    const why = gone.type === 'bossScared' ? gone.why : null;
    const lead = items.find((x) => x.type !== 'dam');
    const owl = why === 'owl' ? [...d.pp.values()].find((x) => x.type === 'owl') : null;
    const bush = [...d.cp.values()].find((x) => x.type === 'bush');
    if (owl) hide.add(owl.id);
    const T0 = why ? 0.35 : 0.05;
    const te = (t) => seg(t, T0, 1);
    return {
      hide, ms: why ? 2600 : 2000, te,
      draw(g, t, now) {
        if (!lead) return;
        const p = leavePath(lead, te(t), W, C);
        const lx = p.x + lead.size / 2;
        const ly = p.y + lead.size * 0.3;
        if (owl) {
          const tx = lead.x - owl.size * 0.6;
          const ty = lead.y - owl.size * 0.5;
          const k = t < 0.45 ? ease(t / 0.45) : 1 - ease((t - 0.45) / 0.55);
          drawMover(g, owl, now, (t < 0.45 ? 1 : -1) * Math.sign(tx - owl.x || 1), lerp(owl.x, tx, k), lerp(owl.y, ty, k) - Math.sin(k * Math.PI) * C * 0.3, owl.size);
        } else if (why) {
          // рой: из куста (или от разорённого улья у ствола) — за тем, кто уходит
          const sx = bush && why === 'hive' ? bush.x + C / 2 : 3.6 * C;
          const sy = bush && why === 'hive' ? bush.y + C * 0.4 : (GROUND - 0.6) * C;
          const k = ease(seg(t, 0, 0.35));
          for (let i = 0; i < 6; i++) {
            const a = now / 110 + i * 1.05;
            const r = C * (0.35 + (i % 3) * 0.12);
            drawMover(g, { type: 'bee' }, now, p.dir, lerp(sx, lx, k) + Math.cos(a) * r - C * 0.2, lerp(sy, ly, k) + Math.sin(a * 1.3) * r * 0.7 - C * 0.2, C * 0.4);
          }
        }
      },
    };
  }

  // --- бобры
  const wood = has('bossWood');
  const b1 = items.find((x) => x.id === 'boss:b1');
  if (wood && b1) {
    const T = posRect(wood.pos, C) || { x: 3 * C, y: (GROUND - 1) * C, w: C, h: C };
    const dam0 = items.find((x) => x.type === 'dam');
    const dam1 = after.find((x) => x.type === 'dam');
    for (const x of [b1, dam0, dam1]) if (x) hide.add(x.id);
    const sz = b1.size;
    const trunkX = 3.5 * C - sz / 2;
    const left = T.x < 3 * C;
    const onTrunk = wood.obj !== 'branch';
    const workX = onTrunk ? T.x + C * 0.55 : T.x + C / 2 - sz / 2 + (left ? C * 0.45 : -C * 0.45);
    const workY = Math.min(gy(sz), T.y + C * 0.62 - sz * (onTrunk ? 0.6 : 0.95));
    const go = onTrunk ? [b1, { x: workX, y: gy(sz) }, { x: workX, y: workY }] : [b1, { x: trunkX, y: gy(sz) }, { x: trunkX, y: workY }, { x: workX, y: workY }];
    const fallX = T.x + C / 2 - sz / 2; // бревно лежит на земле под веткой
    const down = onTrunk ? [go[2], go[1]] : [go[3], go[2], go[1], { x: fallX, y: gy(sz) }];
    const damX = 5.5 * C - sz * 0.45;
    const back = [down[down.length - 1], { x: damX, y: gy(sz) }];
    const home = [back[1], b1];
    const face = onTrunk ? -1 : left ? -1 : 1;
    const logSz = C * 0.7;
    return {
      hide, ms: 3600, te: (t) => seg(t, 0.4, 0.58),
      draw(g, t, now) {
        const dam = t < 0.86 ? dam0 : dam1;
        if (dam) still(g, dam);
        let p;
        let hop = steps(now, C);
        if (t < 0.26) p = along(go, ease(t / 0.26));
        else if (t < 0.44) { p = { ...go[go.length - 1], dir: face }; p.x += face * Math.abs(Math.sin(t * 60)) * C * 0.08; hop = 0; chips(g, onTrunk ? T.x + C * 0.6 : T.x + C / 2, T.y + C * 0.6, seg(t, 0.26, 0.44), C * 0.7, 'wood', 1); }
        else if (t < 0.62) p = along(down, ease(seg(t, 0.44, 0.62)));
        else if (t < 0.84) p = along(back, ease(seg(t, 0.62, 0.84)));
        else p = along(home, ease(seg(t, 0.9, 1)));
        const dir = p.dir || (t > 0.86 ? -1 : face);
        // бревно: лежит, где упало, потом у бобра в зубах, потом на плотине
        if (t >= 0.56 && t < 0.62) drawSprite(g, 'log', fallX + (sz - logSz) / 2, gy(logSz), logSz);
        drawFacing(g, 'beaver', p.x, p.y + hop, sz, 1, dir < 0);
        if (t >= 0.62 && t < 0.86) drawSprite(g, 'log', p.x + sz / 2 + dir * sz * 0.42 - logSz / 2, p.y + hop + sz * 0.62 - logSz / 2, logSz);
        if (t >= 0.86) chips(g, 6.2 * C, (GROUND + 0.4) * C, seg(t, 0.86, 1), C * 0.6, 'wood', 3);
      },
    };
  }
  if (has('damBuilt')) return { hide, ms: 2800, te: (t) => clamp(t / 0.9), draw: () => {} };
  if (has('pond')) return { hide, ms: 1500, te: (t) => t, draw: () => {} };
  if (has('bossDistracted')) {
    const bush = d.removed.find((x) => x.it.type === 'bush');
    const team = items.filter((x) => x.type === 'beaver');
    for (const x of team) hide.add(x.id);
    if (bush) hide.add(bush.it.id);
    return {
      hide, ms: 2400, te: (t) => seg(t, 0.3, 0.8),
      draw(g, t, now) {
        const k = seg(t, 0.25, 0.8);
        if (bush) { shrink(g, bush.it, k); if (k > 0 && k < 1) chips(g, bush.it.x + C / 2, bush.it.y + C / 2, k, C, 'leaf', 2); }
        for (const b of team) {
          const side = b.id === 'boss:b3' ? -1 : 1; // бобрёнок ест слева, взрослые — справа
          const tx = side < 0 ? 4 * C - b.size * 0.55 : 4.75 * C + (b.id === 'boss:b2' ? C * 0.3 : 0);
          const m = t < 0.25 ? ease(t / 0.25) : 1 - ease(seg(t, 0.82, 1));
          const bite = t > 0.25 && t < 0.8 ? Math.abs(Math.sin(t * 40)) * C * 0.06 : 0;
          drawFacing(g, 'beaver', lerp(b.x, tx, m) - side * bite, b.y + (m > 0 && m < 1 ? steps(now, C) : 0), b.size, 1, side > 0);
        }
      },
    };
  }

  // --- вороны
  const takes = evs.filter((e) => e.type === 'crowsTake');
  if (takes.length) {
    const leafSs = LEAF_SEASON[seasonOf(Math.min(step.prev.turn, 32))];
    const pool = d.removed.map((x) => x.it);
    const leaves = [...d.leafGone];
    const jobs = [];
    takes.forEach((ev, i) => {
      const crow = items.find((x) => x.id === `boss:c${i + 1}`);
      if (!crow) return;
      hide.add(crow.id);
      let loot = null;
      if (ev.obj === 'leaf') {
        const v = leaves.shift();
        if (v) loot = { sprite: v.slot + leafSs, x: (3 + (v.side === 'L' ? -(v.k + 1) : v.k + 1)) * C, y: (GROUND - 1 - v.i) * C, size: C, mid: v.slot === 'leafTop' ? 0.25 : 0.75 };
      } else {
        const type = ev.obj === 'egg' ? 'groundEgg' : ev.obj;
        const at = pool.findLastIndex((x) => x.type === type);
        if (at >= 0) { const it = pool.splice(at, 1)[0]; hide.add(it.id); loot = it; }
      }
      jobs.push({ crow, loot, at: i * 0.07 });
    });
    return {
      hide, ownLeaves: true, ms: 2700, te: (t) => seg(t, 0.3, 0.7),
      draw(g, t, now) {
        for (const { crow, loot, at } of jobs) {
          const q = seg(t, at, 0.78 + at);
          const cx = loot ? loot.x + loot.size / 2 - crow.size / 2 : crow.x;
          const cy = loot ? loot.y + loot.size * (loot.mid ?? 0.4) - crow.size * 0.8 : crow.y;
          const m = q < 0.42 ? ease(q / 0.42) : q < 0.52 ? 1 : 1 - ease((q - 0.52) / 0.48);
          const x = lerp(crow.x, cx, m);
          const y = lerp(crow.y, cy, m) - Math.sin(m * Math.PI) * C * 0.5;
          const dir = (q < 0.52 ? 1 : -1) * (cx < crow.x ? -1 : 1);
          if (loot && q < 0.47) drawFacing(g, loot.sprite, loot.x, loot.y, loot.size, 1, loot.flip);
          if (q > 0 && q < 1) drawMover(g, crow, now, dir, x, y, crow.size);
          else drawFacing(g, 'crow', crow.x, crow.y + (q >= 1 ? Math.abs(Math.sin(t * 40)) * C * 0.05 : 0), crow.size, 1, true);
          if (loot && q >= 0.47) {
            // несёт в лапах, на своём месте склёвывает
            const s = Math.min(loot.size, C * 0.6) * (q >= 1 ? 1 - seg(t, 0.78 + at, 1) : 1);
            if (s > 2) drawSprite(g, loot.sprite, x + crow.size / 2 - s / 2, Math.min(y + crow.size * 0.7, gy(s)), s);
          }
        }
      },
    };
  }

  // --- медведь
  const bear = items.find((x) => x.type === 'bossBear');
  const ev = evs.find((e) => ['bossFed', 'bossHive', 'bossDig', 'bossBark', 'bossBreak'].includes(e.type));
  if (bear && ev) {
    hide.add(bear.id);
    const T = (ev.pos && posRect(ev.pos, C)) || { x: 3 * C, y: GROUND * C, w: C, h: C };
    // вещь, которую он берёт: пропадает, когда он до неё добрался
    const want = ev.type === 'bossFed' ? (ev.obj === 'egg' ? ['groundEgg'] : ev.obj === 'nuts' ? ['nutsFallen'] : ['applesFallen', 'apple'])
      : ev.type === 'bossHive' ? ['bush', 'hive'] : ev.type === 'bossDig' ? [ev.obj] : [];
    const got = d.removed.map((x) => x.it).findLast((x) => want.includes(x.type));
    const runs = got && got.type === 'hedgehog'; // ёж убегает, а не съеден
    if (got && !runs) hide.add(got.id);
    const high = (got ? got.y : T.y) < (GROUND - 0.2) * C && ev.type !== 'bossDig';
    const tx = high ? 3.5 * C : got ? got.x + got.size / 2 : T.x + T.w / 2;
    const px = Math.min(W - bear.size, high ? tx + C * 0.05 : tx - bear.size * 0.12); // морда слева — встаёт справа от цели
    const drops = high && got && got.type === 'apple'; // высокое яблоко: трясёт ствол, оно падает
    const eatX = drops ? got.x + got.size / 2 - bear.size * 0.12 : px;
    return {
      hide, ms: 3000, te: (t) => seg(t, 0.38, 0.62),
      meal: ev.type === 'bossFed' && got ? { x: got.x, y: drops ? gy(got.size) : got.y, w: got.size, h: got.size } : null,
      draw(g, t, now) {
        let x = px;
        let spr;
        let dir = -1;
        let y = bear.y;
        const walk = `bossBear~${1 + (Math.floor(now / 160) % 2)}`;
        if (t < 0.28) { x = lerp(bear.x, px, ease(t / 0.28)); spr = walk; }
        else if (t < 0.76) {
          const q = seg(t, 0.28, 0.76);
          if (high && (!drops || q < 0.45)) {
            // встал на дыбы: бьёт лапами или трясёт ствол
            spr = 'bossBear~4';
            x += Math.sin(t * 70) * C * 0.05;
            chips(g, 3.55 * C, bear.y + C * 0.4, (q * 2) % 1, C * 0.8, ev.type === 'bossHive' ? 'honey' : 'wood', 2);
          } else {
            x = drops ? lerp(px, eatX, seg(q, 0.45, 0.6)) : px;
            spr = Math.floor(now / 200) % 2 ? 'bossBear~3' : 'bossBear';
            if (ev.type === 'bossDig') chips(g, tx, (GROUND + 0.6) * C, (q * 2) % 1, C * 0.8, 'wood', 5);
          }
        } else { const k = ease(seg(t, 0.76, 1)); x = lerp(eatX, bear.x, k); spr = k < 0.98 ? walk : 'bossBear'; dir = k < 0.98 && bear.x > eatX ? 1 : -1; }
        if (got && !runs) {
          if (drops) {
            const f = seg(t, 0.38, 0.5);
            shrink(g, { ...got, y: lerp(got.y, gy(got.size * 0.7), f * f), size: lerp(got.size, got.size * 0.7, f) }, seg(t, 0.6, 0.74));
          } else shrink(g, got, seg(t, 0.42, 0.7));
        }
        drawFacing(g, spr, x, y, bear.size, 1, dir < 0);
      },
    };
  }
  return null;
}

// Капли силы: появляются из места встречи и падают к корням; от корней поднимаются к новой клетке или летят в вредителя.
export function drawDrops(g, list, t, C, now) {
  for (const p of list) {
    const lag = p.k * 0.1;
    // сначала сама встреча, потом капля
    const q = p.kind === 'gain' ? seg(t, 0.35 + lag * 0.6, 0.94 + lag * 0.18) : seg(t, lag * 0.6, 0.36 + lag * 0.6);
    if (q <= 0 || q >= 1) continue;
    const e = p.kind === 'gain' ? q * q : ease(q);
    const spread = p.kind === 'gain' ? (p.k - (p.n - 1) / 2) * C * 0.4 * (1 - e) : 0;
    const arc = p.kind === 'drive' ? -Math.sin(e * Math.PI) * C * 0.9 : p.kind === 'gain' ? -Math.sin(Math.min(1, q * 3) * Math.PI) * C * 0.3 : 0;
    const s = C * 0.55 * (p.kind === 'gain' ? Math.min(1, q * 5) : 1);
    drawSprite(g, 'drop', lerp(p.from.x, p.to.x, e) - s / 2 + spread, lerp(p.from.y, p.to.y, e) - s / 2 + arc, s);
  }
}
