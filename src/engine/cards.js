// Состав колод (раздел 4 спецификации + решения Q-12, Q-20).

export const DECKS = {
  trunk: { trunk: 10 },
  branch: { branch: 21 },
  buff: {
    bird: 3, woodpecker: 3, nest: 4, flower: 4, bee: 6, bush: 2, bark: 6, grass: 3, squirrel: 2, // 13-й круг: дятлов 3, пчёл 6, коры 6 (16.12.2026)
    hedgehog: 2, anthill: 2, // ёж и муравейник — 6-й круг, решение владельца 08.12.2026
    owl: 2, worm: 2, // сова и черви — 13-й круг, решение владельца 16.12.2026
  },
  debuff: {
    snake: 3, cuckoo: 4, beaver: 8, beetle: 3, // бобров 8 вместо 4 — баланс Q-37, 03.12.2026
    caterpillarGreen: 2, caterpillarBlack: 2, bear: 3, eagle: 3,
    moose: 3, wolf: 2, hurricane: 2, fox: 1, boar: 1, // лиса и кабан — нейтральные, по одной (решение владельца 23.12.2026, tree-v33) // лось, волк, ураган — решение владельца 08.12.2026
    vole: 3, crow: 3, leafBeetle: 3, fungus: 3, // полёвка, ворона, трутовик — 8-й круг; листоед вместо омелы — tree-v29, 22.12.2026
  },
  weather: { rain: 8, sun: 8, wind: 8, lightning: 4, wildfire: 4 }, // пожаров 4: было 8 (Q-37), вернули 4 по выбору владельца 07.12.2026
  leaf: { leaf: 20 },
};

// Живые существа (раздел 4 + Q-23: бобр и короед тоже живые).
export const LIVING = new Set([
  'bird', 'eagle', 'woodpecker', 'bee', 'snake', 'cuckoo', 'chick',
  'caterpillarGreen', 'caterpillarBlack', 'bear', 'squirrel', 'crowChick', 'eagleChick',
  'beaver', 'beetle', 'moose', 'hedgehog', 'vole', 'crow', 'owl', 'leafBeetle', 'fox', 'boar', // полёвка и ворона — 8-й круг; листоед — tree-v29
]);

// tree-v32 (решение владельца 22.12.2026): нейтральные — и помогают, и мешают; приходят вместе с дебафами
export const NEUTRAL = new Set(['wolf', 'eagle', 'fox', 'boar']); // tree-v33: лиса и кабан

export const CATERPILLARS = new Set(['caterpillarGreen', 'caterpillarBlack']);

export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
// 11-й круг (решение владельца 14.12.2026): зимой карта пожара — просто «Гололёд» (своё имя и картинка).
export function weatherShown(type, season) {
  return type === 'wildfire' && season === 'winter' ? 'ice' : type;
}
export const TURNS = 32;
export const TRUNK_MAX = 10;
export const BRANCH_LEN = 3;
export const MAX_BRANCHES = 7;
// 12-й круг, решение владельца 15.12.2026: карты не к сезону не приходят в руку,
// пока в колоде есть подходящие. Карт, которых нет в таблице, это не касается.
const SPR_SUM = ['spring', 'summer'];
const NO_WINTER = ['spring', 'summer', 'autumn'];
export const SEASONAL = {
  flower: SPR_SUM, bee: SPR_SUM, nest: SPR_SUM, caterpillarGreen: SPR_SUM, caterpillarBlack: SPR_SUM, cuckoo: SPR_SUM,
  grass: NO_WINTER, hedgehog: NO_WINTER, worm: NO_WINTER, anthill: NO_WINTER, snake: NO_WINTER, bear: NO_WINTER, beetle: NO_WINTER, leafBeetle: NO_WINTER,
};
export const HOG_TURNS = 2; // 12-й круг: ёж уходит через 2 хода (было 4)
export const HAND_MAX = 5; // 10-й круг, решение владельца 10.12.2026 (было 4)

export function seasonOf(turn) {
  return SEASONS[Math.min(3, Math.floor((turn - 1) / 8))];
}
