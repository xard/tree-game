// Детерминированный RNG (mulberry32). Состояние хранится в GameState.rng,
// поэтому партия полностью воспроизводится по seed и списку действий.

export function hashSeed(seed) {
  const str = String(seed);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h | 0;
}

export function rand(s) {
  let t = (s.rng = (s.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function randInt(s, n) {
  return Math.floor(rand(s) * n);
}

export function pick(s, arr) {
  return arr.length ? arr[randInt(s, arr.length)] : undefined;
}
