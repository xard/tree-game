// Правила партии на сайте (решение владельца 26.12.2026): капли силы, закрытые карты, супер-дебафы, высота 12.
// В самом движке значения по умолчанию прежние — на них держатся старые тесты.
export const RULES = {
  tall: 12,
  rainGrow: 1,
  crownLen: 0,
  fair: 1,
  debuffs: [5, 5, 6, 6],
  forecast2: false,
  fcHide: { owl: 1, bait: 1 },
  bushHive: 1,
  sap: { start: 2, base: 4, winterBase: 3, perLeaf: 1, grow: 2, cap: 10, price: { branch: 1, leaf: 0, bark: 1, grass: 1, bush: 3, flower: 1, bee: 1, nest: 1, bird: 3, woodpecker: 3, squirrel: 3, hedgehog: 3, anthill: 2, owl: 2, worm: 3 } },
  // первые 3 клетки ствола — даром, дальше 1 капля за клетку, 12-я — 2 капли
  force: { start: 4, cap: 8, free: 3, chain: 1, rain: 1, tiers: [[11, 2]] },
  drive: { cost: 1, boss: 2 },
  // день прихода: бобры — 7–9-й ход, медведь — 11–14-й, вороны — 14–17-й
  bosses: ['beavers', 'bear', 'crows'],
  bossAt: { beavers: 7, bear: 11, crows: 14 },
  deckExtra: {
    debuff: { bear: -3 },
    buff: { bird: 1, nest: 1, squirrel: 1, owl: 1, woodpecker: 1, anthill: -1, grass: -1, bark: -1, worm: -1 },
    trunk: { trunk: 2 },
  },
};
