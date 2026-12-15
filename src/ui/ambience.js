// Сезон и погода на фоне поля (12-й круг, просьба владельца 15.12.2026).
// Всё рисуется за деревом, сразу после неба. Положение каждой частицы — чистая функция времени,
// поэтому состояния нет: при time == null частицы стоят на месте (анимации выключены).

const HASH = (k, n) => {
  const x = Math.sin(k * 127.1 + n * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

// Частица k: падает со скоростью vy (клеток в секунду), качается с амплитудой sway (клеток).
function fall(k, t, W, Hs, C, vy, sway, vx = 0) {
  const sp = 0.7 + HASH(k, 3) * 0.6;
  const y0 = HASH(k, 1) * Hs;
  const x0 = HASH(k, 2) * W;
  const y = (((y0 + (t / 1000) * vy * C * sp) % Hs) + Hs) % Hs;
  const x = ((((x0 + (t / 1000) * vx * C * sp + Math.sin(t / 900 + k) * sway * C) % W) + W) % W);
  return { x, y, sp };
}

function px(g, x, y, s, color, a) {
  g.globalAlpha = a;
  g.fillStyle = color;
  g.fillRect(Math.round(x), Math.round(y), s, s);
}

function snow(g, n, t, W, Hs, C, big) {
  const p = Math.max(2, Math.round(C / 16));
  for (let k = 0; k < n; k++) {
    const q = fall(k, t, W, Hs, C, big ? 1.1 : 0.6, 0.35, big ? -0.25 : 0);
    const s = HASH(k, 5) < 0.3 ? p * 2 : p;
    px(g, q.x, q.y, s, '#ffffff', 0.85);
  }
}

function rain(g, n, t, W, Hs, C, heavy) {
  const lw = Math.max(1, Math.round(C / 24));
  g.strokeStyle = heavy ? '#5d7fa6' : '#6f9cc8';
  g.lineWidth = lw;
  const len = C * (heavy ? 0.5 : 0.35);
  for (let k = 0; k < n; k++) {
    const q = fall(k, t, W, Hs + len, C, heavy ? 9 : 6, 0, heavy ? -1.6 : -0.8);
    g.globalAlpha = heavy ? 0.55 : 0.45;
    g.beginPath();
    g.moveTo(q.x, q.y - len);
    g.lineTo(q.x + len * (heavy ? 0.25 : 0.15), q.y);
    g.stroke();
  }
}

// Падающий лист: маленький ромбик своего цвета, крутится.
function leaves(g, n, t, W, Hs, C, colors, wind) {
  const p = Math.max(2, Math.round(C / 14));
  for (let k = 0; k < n; k++) {
    const q = fall(k + 50, t, W, Hs, C, wind ? 0.9 : 0.45, wind ? 0.2 : 0.6, wind ? 3.5 : 0.15);
    const c = colors[k % colors.length];
    const flip = Math.sin(t / 300 + k) > 0;
    g.globalAlpha = 0.9;
    g.fillStyle = c;
    g.fillRect(Math.round(q.x), Math.round(q.y), flip ? p * 2 : p, flip ? p : p * 2);
  }
}

function sun(g, t, W, C, a) {
  const cx = W - C * 0.9;
  const cy = C * 0.9;
  const r = C * 0.45;
  const grad = g.createRadialGradient(cx, cy, r * 0.3, cx, cy, r * 4);
  grad.addColorStop(0, 'rgba(255,236,150,0.75)');
  grad.addColorStop(1, 'rgba(255,236,150,0)');
  g.globalAlpha = a;
  g.fillStyle = grad;
  g.fillRect(cx - r * 4, cy - r * 4, r * 8, r * 8);
  g.strokeStyle = '#ffd34d';
  g.lineWidth = Math.max(2, C / 16);
  const rot = t / 4000;
  for (let k = 0; k < 10; k++) {
    const ang = rot + (k * Math.PI) / 5;
    g.globalAlpha = a * 0.6;
    g.beginPath();
    g.moveTo(cx + Math.cos(ang) * r * 1.4, cy + Math.sin(ang) * r * 1.4);
    g.lineTo(cx + Math.cos(ang) * r * 2.3, cy + Math.sin(ang) * r * 2.3);
    g.stroke();
  }
  g.globalAlpha = a;
  g.fillStyle = '#ffd34d';
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.fill();
}

function windStreaks(g, n, t, W, Hs, C) {
  g.strokeStyle = '#ffffff';
  g.lineWidth = Math.max(1, Math.round(C / 20));
  for (let k = 0; k < n; k++) {
    const y = HASH(k, 7) * Hs;
    const len = C * (1 + HASH(k, 8) * 1.5);
    const x = ((HASH(k, 9) * (W + len) + (t / 1000) * C * 6 * (0.8 + HASH(k, 4) * 0.6)) % (W + len * 2)) - len;
    g.globalAlpha = 0.5;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + len / 2, y - C * 0.12 * Math.sin(t / 200 + k), x + len, y);
    g.stroke();
  }
}

function clouds(g, t, W, C, color, a) {
  g.fillStyle = color;
  for (let k = 0; k < 4; k++) {
    const x = ((HASH(k, 11) * W + (t / 1000) * C * 0.15) % (W + C * 3)) - C * 1.5;
    const y = C * (0.3 + HASH(k, 12) * 1.6);
    g.globalAlpha = a;
    for (const [dx, dy, r] of [[0, 0, 0.55], [0.55, -0.2, 0.65], [1.15, 0, 0.5], [0.6, 0.25, 0.55]]) {
      g.beginPath();
      g.arc(x + dx * C, y + dy * C, r * C, 0, Math.PI * 2);
      g.fill();
    }
  }
}

function lightning(g, t, W, Hs, C) {
  g.globalAlpha = 0.28;
  g.fillStyle = '#3c4250';
  g.fillRect(0, 0, W, Hs);
  clouds(g, t, W, C, '#5a6170', 0.75);
  // вспышка раз в ~3 секунды
  const ph = (t % 3200) / 3200;
  if (ph < 0.06) {
    const n = Math.floor(t / 3200);
    g.globalAlpha = 0.55 * (1 - ph / 0.06);
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, W, Hs);
    g.globalAlpha = 0.95;
    g.strokeStyle = '#fff6a8';
    g.lineWidth = Math.max(2, C / 12);
    let x = (HASH(n, 13) < 0.5 ? 0.8 : 5.2) * C;
    let y = C * 0.8;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 6; k++) {
      x += (HASH(n * 7 + k, 14) - 0.5) * C * 0.9;
      y += C * 0.7;
      g.lineTo(x, y);
    }
    g.stroke();
  }
}

function embers(g, n, t, W, Hs, C) {
  const grad = g.createLinearGradient(0, Hs, 0, Hs - C * 4);
  grad.addColorStop(0, 'rgba(230,90,30,0.35)');
  grad.addColorStop(1, 'rgba(230,90,30,0)');
  g.globalAlpha = 1;
  g.fillStyle = grad;
  g.fillRect(0, Hs - C * 4, W, C * 4);
  const p = Math.max(2, Math.round(C / 16));
  for (let k = 0; k < n; k++) {
    const q = fall(k + 90, -t, W, Hs, C, 0.8, 0.3); // летят вверх
    px(g, q.x, q.y, p, HASH(k, 6) < 0.5 ? '#ffb52e' : '#ff6a1f', 0.8);
  }
}

function haze(g, t, W, Hs, C, color, a) {
  for (let k = 0; k < 5; k++) {
    const x = ((HASH(k, 21) * W + (t / 1000) * C * 0.3) % (W + C * 4)) - C * 2;
    const y = C * (1 + HASH(k, 22) * 7);
    const grad = g.createRadialGradient(x, y, 0, x, y, C * 2.2);
    grad.addColorStop(0, color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = a;
    g.fillStyle = grad;
    g.fillRect(x - C * 2.2, y - C * 2.2, C * 4.4, C * 4.4);
  }
}

function frost(g, t, W, Hs, C) {
  g.globalAlpha = 0.18;
  g.fillStyle = '#bfe3ff';
  g.fillRect(0, 0, W, Hs);
  const p = Math.max(2, Math.round(C / 16));
  for (let k = 0; k < 18; k++) {
    const x = HASH(k, 31) * W;
    const y = HASH(k, 32) * Hs;
    const tw = (Math.sin(t / 400 + k * 1.7) + 1) / 2;
    g.globalAlpha = 0.25 + 0.6 * tw;
    g.fillStyle = '#ffffff';
    g.fillRect(Math.round(x), Math.round(y - p), p, p * 3);
    g.fillRect(Math.round(x - p), Math.round(y), p * 3, p);
  }
}

const AUTUMN = ['#e0a526', '#d9771e', '#c4501d', '#e8c246'];
const GREEN = ['#6fb24a', '#4f9a3a'];
const PETALS = ['#f6c6d0', '#ffffff', '#f2a7a0'];

// weather — погода этого хода (прогноз; зимний пожар уже 'ice'), season — сезон.
export function drawAmbience(g, { season, weather, t, W, Hs, C }) {
  const T = t ?? 0;
  g.save();
  // 1. погода этого хода
  const w = weather ? `${weather}:${season}` : '';
  let calm = false; // погода спокойная — сезонные частицы как обычно
  switch (w) {
    case 'rain:spring':
    case 'rain:summer':
      clouds(g, T, W, C, '#ffffff', 0.55);
      rain(g, 40, T, W, Hs, C, false);
      break;
    case 'rain:autumn':
      g.globalAlpha = 0.18;
      g.fillStyle = '#44505e';
      g.fillRect(0, 0, W, Hs);
      clouds(g, T, W, C, '#7d8794', 0.7);
      rain(g, 80, T, W, Hs, C, true);
      break;
    case 'rain:winter':
      clouds(g, T, W, C, '#ffffff', 0.6);
      snow(g, 70, T, W, Hs, C, true);
      break;
    case 'sun:spring':
    case 'sun:summer':
    case 'sun:autumn':
    case 'sun:winter':
      sun(g, T, W, C, season === 'winter' ? 0.75 : 0.95);
      calm = true;
      break;
    case 'wind:spring':
    case 'wind:summer':
    case 'wind:autumn':
    case 'wind:winter':
      windStreaks(g, 9, T, W, Hs, C);
      if (season === 'winter') snow(g, 30, T * 1.4, W, Hs, C, true);
      else leaves(g, 10, T, W, Hs, C, season === 'autumn' ? AUTUMN : GREEN, true);
      break;
    case 'lightning:spring':
    case 'lightning:summer':
    case 'lightning:autumn':
    case 'lightning:winter':
      lightning(g, T, W, Hs, C);
      if (season !== 'winter') rain(g, 25, T, W, Hs, C, false);
      break;
    case 'wildfire:spring':
    case 'wildfire:summer':
      embers(g, 22, T, W, Hs, C);
      calm = true;
      break;
    case 'wildfire:autumn':
      haze(g, T, W, Hs, C, 'rgba(120,110,100,0.5)', 0.8);
      calm = true;
      break;
    case 'ice:winter':
      frost(g, T, W, Hs, C);
      calm = true;
      break;
    default:
      calm = true;
  }
  // 2. сезон — тихий фон, если погода сама ничего не сыплет
  if (calm) {
    if (season === 'winter') snow(g, 22, T, W, Hs, C, false);
    else if (season === 'autumn') leaves(g, 7, T, W, Hs, C, AUTUMN, false);
    else if (season === 'spring') leaves(g, 6, T, W, Hs, C, PETALS, false);
    else if (season === 'summer') {
      // летом в воздухе пух и пыльца — редкие светлые точки
      const p = Math.max(2, Math.round(C / 18));
      for (let k = 0; k < 10; k++) {
        const q = fall(k + 70, T, W, Hs, C, 0.12, 0.8, 0.2);
        px(g, q.x, q.y, p, '#fff8d0', 0.7);
      }
    }
  }
  g.restore();
}
