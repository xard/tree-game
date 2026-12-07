// Тексты интерфейса: русский и английский.

export const STRINGS = {
  ru: {
    title: 'Дерево',
    turn: 'Ход',
    seasons: { spring: 'весна', summer: 'лето', autumn: 'осень', winter: 'зима' },
    endTurn: 'Закончить ход',
    discard: 'Сбросить',
    cancel: 'Отмена',
    newGame: 'Новая игра',
    rules: 'Правила',
    fullscreen: 'Во весь экран',
    lang: 'EN',
    handOver: 'На руке больше 4 карт — сбросьте лишние',
    pickTarget: 'Выберите место на дереве',
    noTarget: 'Эту карту сейчас некуда положить',
    choosePrune: 'Летнее солнце: выберите крайнюю клетку ветки, которую уберёте',
    win: 'Победа! Ствол вырос до 10 клеток.',
    lose: 'Поражение: 32 хода прошли, ствол не вырос.',
    loseNoTrunk: 'Поражение: от ствола не осталось ни одной клетки.',
    decks: 'Колоды',
    deckNames: { trunk: 'ствол', branch: 'ветки', buff: 'бафы', debuff: 'дебафы', weather: 'погода', leaf: 'листья' },
    effects: {
      wildfire: 'пожар горит',
      smoke: 'дым до конца осени',
      fireRing: 'огонь вокруг дерева',
      snakeFast: 'змеи быстрее',
      birdBoost: 'птицы ×2',
      pestBoost: 'бобр и медведь ×2',
      frozen: 'снег: существа пропустят ход',
      extra: 'солнце: существа сходят дважды',
    },
    seed: 'Партия',
    log: 'События',
    empty: 'Пусто',
    cellInfo: 'На клетке',
    names: {
      trunk: 'Ствол', branch: 'Ветка', leaf: 'Лист', bird: 'Птица', woodpecker: 'Дятел', nest: 'Гнездо',
      flower: 'Цветок', bee: 'Пчела', bush: 'Куст', bark: 'Кора', grass: 'Трава', squirrel: 'Белка',
      hive: 'Улей', snake: 'Змея', cuckoo: 'Кукушка', beaver: 'Бобр', beetle: 'Короед',
      caterpillarGreen: 'Зелёная гусеница', caterpillarBlack: 'Чёрная гусеница', bear: 'Медведь',
      eagle: 'Орёл', rain: 'Дождь', sun: 'Солнце', wind: 'Ветер', lightning: 'Молния', wildfire: 'Пожар',
      egg: 'Яйцо', redEgg: 'Красное яйцо', chick: 'Кукушонок', butterfly: 'Бабочка', nutsFallen: 'Орехи',
      hollow: 'Дупло', nut: 'Орех',
    },
    desc: {
      branch: 'Новая ветка у любой клетки ствола или продолжение ветки наружу, до 3 клеток.',
      leaf: 'Кладётся на ветку сверху или снизу. Если клетку ветки должно убрать — уходит лист.',
      bird: 'Садится на ветку. На следующий ход вьёт гнездо. Охотится на гусениц.',
      woodpecker: 'Садится наверх ствола. Если на дереве есть короед, сразу съедает ближайшего, потом — по одному за ход. В конце хода делает дупло.',
      nest: 'На клетку ветки. На следующий ход в гнезде появляется яйцо, из него — птица.',
      flower: 'Только на свободную клетку ветки. На цветок сажают пчелу.',
      bee: 'Сажается на цветок, каждый ход опыляет ближайший. После 2 опылений — улей на руку.',
      bush: 'Растёт на корне. Бобр сначала 2 хода ест куст и только потом берётся за ствол.',
      bark: 'На клетку ствола. Принимает удар вместо клетки.',
      grass: 'На пустой корень (без куста). На следующий ход становится кустом.',
      squirrel: 'В дупло. Каждый ход приносит орех. 2 ореха падают: куст, бобр убегает.',
      hive: 'Только на свободную клетку ветки. Со следующего хода 4 хода прогоняет бобров. Медведь идёт к нему.',
    },
    weatherDesc: {
      'rain:spring': '+2 листа на руку', 'rain:summer': '+1 ветка на руку',
      'rain:autumn': 'Ливень смывает всех существ и объекты', 'rain:winter': 'Снег: существа пропускают ход',
      'sun:spring': '+1 цветок и +1 лист на руку', 'sun:summer': 'Уберите одну клетку ветки',
      'sun:autumn': 'Змеи ползут на клетку быстрее', 'sun:winter': 'Существа сходят дважды',
      'wind:spring': 'Птицы выпадают вдвое чаще', 'wind:summer': 'Бобр и медведь выпадают вдвое чаще',
      'wind:autumn': 'Сдувает листья, гнёзда, цветы, ульи, дым', 'wind:winter': 'Сдувает всех существ',
      'lightning:spring': 'Гром: все существа, кроме змей, уходят', 'lightning:summer': 'Молния сбивает случайную ветку',
      'lightning:autumn': 'Молния сбивает случайную ветку', 'lightning:winter': 'Снимает всю кору',
      'wildfire:spring': 'Со следующего хода пожар 2 хода жжёт ствол снизу (дождь тушит раньше)', 'wildfire:summer': 'Горят ветки у 2 клеток',
      'wildfire:autumn': 'Дым: существа не садятся на дерево', 'wildfire:winter': 'Огонь вокруг: бобр, медведь, змея не подходят',
    },
    // «3 бобра»: формы для 1 / 2–4 / 5+
    counts: {
      beaver: ['бобр', 'бобра', 'бобров'], beetle: ['короед', 'короеда', 'короедов'],
      caterpillarGreen: ['зелёная гусеница', 'зелёные гусеницы', 'зелёных гусениц'],
      caterpillarBlack: ['чёрная гусеница', 'чёрные гусеницы', 'чёрных гусениц'],
      bird: ['птица', 'птицы', 'птиц'], bee: ['пчела', 'пчелы', 'пчёл'], snake: ['змея', 'змеи', 'змей'],
      bear: ['медведь', 'медведя', 'медведей'], eagle: ['орёл', 'орла', 'орлов'], cuckoo: ['кукушка', 'кукушки', 'кукушек'],
      chick: ['кукушонок', 'кукушонка', 'кукушат'], butterfly: ['бабочка', 'бабочки', 'бабочек'],
      woodpecker: ['дятел', 'дятла', 'дятлов'], squirrel: ['белка', 'белки', 'белок'], nest: ['гнездо', 'гнезда', 'гнёзд'],
      egg: ['яйцо', 'яйца', 'яиц'], redEgg: ['красное яйцо', 'красных яйца', 'красных яиц'], flower: ['цветок', 'цветка', 'цветков'],
      hive: ['улей', 'улья', 'ульев'], leaf: ['лист', 'листа', 'листьев'], branch: ['ветка', 'ветки', 'веток'],
      bark: ['кора', 'коры', 'кор'], bush: ['куст', 'куста', 'кустов'], grass: ['трава', 'травы', 'трав'],
      times: ['раз', 'раза', 'раз'],
    },
    pestDoingMany: {
      beaver: 'грызут ствол снизу', beaverBush: 'едят куст, потом возьмутся за ствол', beetle: 'едят кору',
      caterpillarGreen: 'едят листья', caterpillarBlack: 'едят цветы', hungry: 'голодные — сгрызут нижнюю клетку ствола',
    },
    // через что пропало
    viaLine: {
      trunk: 'Вместе с клеткой ствола пропали: {list}', branch: 'Вместе с клеткой ветки пропали: {list}',
      bush: 'Вместе с кустом пропали: {list}',
    },
    causeName: {
      beaver: 'бобр', bear: 'медведь', fire: 'пожар', lightning: 'молния', sun: 'летнее солнце', beetle: 'голодный короед',
      caterpillarGreen: 'голодная гусеница', caterpillarBlack: 'голодная гусеница', trunk: 'ушла вместе с клеткой ствола',
    },
    noWhy: {
      phase: 'сейчас не ваш ход', smoke: 'дым до конца осени: живые не садятся на дерево', branchesFull: 'все ветки уже полные (по 3 клетки), а новых веток больше не поставить',
      leavesFull: 'на всех клетках веток уже по 2 листа', noBranch: 'на дереве нет ни одной клетки ветки', eagle: 'орёл на верхушке не подпускает птиц',
      branchesBusy: 'на всех клетках веток уже что-то есть', noFlower: 'на дереве нет цветов', flowersBusy: 'на всех цветах уже кто-то сидит (пчела или чёрная гусеница)',
      barkFull: 'кора уже на всех клетках ствола', bushExists: 'куст уже есть: он может быть только один, а трава сажается только на пустой корень', grassExists: 'трава уже растёт на корне',
      noHollow: 'на стволе нет дупла (его делает дятел)', hollowsBusy: 'во всех дуплах уже сидят белки', none: '',
    },
    waitLabel: 'У нижней клетки ствола (сходят, когда вы закончите ход)',
    waitShort: 'У ствола:',
    animSpeed: ['Анимация выключена', 'Анимация: обычная', 'Анимация: быстрая'],
    waitDoes: {
      bear: 'полезет к улью и сметёт всё на пути; без улья дойдёт до верхушки и уйдёт', woodpecker: 'съест короеда, сделает дупло',
      snake: 'поползёт к ближайшему существу и укусит его (яйца съест)', cuckoo: 'подложит красное яйцо в гнездо',
    },
    // журнал: части хода, места, что делают дебафы
    phases: {
      grow: 'Рост', deal: 'На руку', player: 'Ваши ходы', creatures: 'Существа',
      debuff: 'Дебафы', weather: 'Погода', end: 'Конец хода',
    },
    pos: {
      trunk: 'клетка ствола {row}', branchL: 'левая ветка у клетки {row}', branchR: 'правая ветка у клетки {row}',
      far: ', {n}-я от ствола', root: 'корень', bush: 'куст',
    },
    debuffDo: {
      snake: 'Кусает существ на своей клетке и ест яйца, потом ползёт к ближайшей добыче. Бобра тоже кусает.',
      beaver: 'Со следующего хода грызёт ствол снизу; если есть куст — сначала 2 хода ест куст. Улей прогоняет.',
      beetle: 'Съедает кору и спускается к следующей коре; коры нет — уходит.',
      caterpillarGreen: 'Съест лист и через ход станет бабочкой. Птица её съест.',
      caterpillarBlack: 'Съест цветок и через ход станет бабочкой. Птица её съест.',
      bear: 'Идёт к улью и сметает всё на пути (кору, листья, существ); улья нет — лезет на верхушку и уходит.',
      eagle: 'Забирает змею, бобра или птицу; если некого — 2 хода сторожит верхушку от змей и бобров.',
      cuckoo: 'Занимает свободное гнездо и подкладывает красное яйцо — из него вылупится кукушонок.',
      hungry: 'Есть нечего: сидит на низу ствола и в следующий ход сгрызёт нижнюю клетку ствола (кора примет укус).',
      noGrow: 'Пока вредитель на дереве, ствол не растёт.',
    },
    pestDoing: {
      beaver: 'грызёт ствол снизу', beaverBush: 'ест куст, потом возьмётся за ствол', beetle: 'ест кору',
      caterpillarGreen: 'ест листья', caterpillarBlack: 'ест цветы', hungry: 'голодный — сгрызёт нижнюю клетку ствола',
    },
    blockedBy: 'Ствол не вырос — мешает вредитель:',
    blockedFire: 'Ствол не вырос — идёт пожар (потушит только дождь)',
    causeLine: {
      thunder: 'Гром — ушли с дерева: {list}', wind: 'Ветер сдул: {list}', downpour: 'Ливень смыл: {list}',
      fire: 'Сгорело: {list}', lightning: 'Упало вместе с веткой: {list}', sun: 'Упало вместе с веткой: {list}',
      bear: 'Медведь смёл: {list}', beaver: 'Пропало по вине бобра: {list}', beetle: 'Пропало вместе с клеткой ствола: {list}',
      caterpillarGreen: 'Пропало вместе с клеткой ствола: {list}', caterpillarBlack: 'Пропало вместе с клеткой ствола: {list}',
      nothingToEat: 'Ушли — нечего есть: {list}', noBark: 'Ушли — кора кончилась: {list}', noTrunk: 'Ушли — ствола нет: {list}',
      noFlowers: 'Улетели — нет цветов: {list}', lost: 'Ушли: {list}',
    },
    nobodyHit: 'На дереве никого не задело',
    trackFuture: 'Ход {n} ({season}): погода ещё не выпала',
    trackPast: 'Ход {n} ({season}) — {what}: {effect}',
    why: { deal: 'раздача', rain: 'дождь', sun: 'солнце', bee: 'пчела', pest: 'на дереве вредитель', fire: 'идёт пожар' },
    back: {
      smoke: 'дым', fireRing: 'огонь вокруг дерева', eagle: 'орёл на верхушке', noTrunk: 'нет ствола',
      hive: 'улей', noBark: 'нет коры', nothingToEat: 'нечего есть', noNest: 'нет свободного гнезда', unknown: '',
    },
    ev: {
      grow: 'Ствол вырос: {row} из 10',
      gain: 'На руку: {what} ({why})',
      play: 'Сыграно: {what}',
      discard: 'В отбой: {what}',
      reshuffle: 'Колода «{deck}» замешана заново из отбоя',
      branchCellLost: 'Потеряна клетка ветки ({by})',
      leafShield: 'Лист ушёл вместо клетки ветки ({by})',
      trunkLost: 'Потеряна клетка ствола ({by}) — всё выше осело на клетку',
      barkShield: 'Кора приняла удар',
      branchShield: 'Полная ветка приняла удар на себя',
      autumnOver: 'Осень кончилась: дым рассеялся',
      frozen: 'Снег: существа пропускают ход',
      extraMoves: 'Солнце: существа ходят дважды',
      burn: 'Пожар жжёт нижнюю клетку ствола',
      fireOut: 'Пожар потушен',
      fireBurnedOut: 'Пожар догорел сам',
      fireStarts: 'Начался пожар: со следующего хода он жжёт ствол снизу',
      growBlocked: 'Ствол не вырос: {why}',
      hungryArrives: '{what}: есть нечего — вредитель ждёт на низу ствола',
      hungryBites: '{what}: голодный вредитель грызёт нижнюю клетку ствола',
      eggLaid: 'В гнезде появилось яйцо',
      chickHatched: 'Из красного яйца вылупился кукушонок',
      bushGrown: 'Вырос куст',
      hiveExpired: 'Улей опустел и исчез',
      beeAppears: 'На опылённом цветке появилась пчела',
      birdHatched: 'Из яйца вылупилась птица',
      birdLost: 'Птенцу негде сесть — улетел',
      nestBuilt: 'Птица свила гнездо',
      birdEats: 'Птица съела гусеницу',
      woodpeckerEats: 'Дятел съел короеда',
      pollinate: 'Пчела опылила цветок',
      hiveAppears: 'Появился улей',
      snakeEatsEgg: 'Змея съела яйцо',
      snakeBites: 'Змея укусила: {what}',
      eagleRepels: 'Орёл прогнал змею',
      snakeRests: 'Змея переваривает и пропускает ход',
      beaverScared: 'Бобр испугался и убежал',
      beaverEatsBush: 'Бобр грызёт куст ({n} из 2; на втором разе куст пропадает)',
      beaverGnaws: 'Бобр грызёт ствол',
      beetleEats: 'Короед съел кору',
      metamorph: 'Гусеница превратилась в бабочку',
      caterpillarEats: '{what} поела',
      butterflyPollinates: 'Бабочка опылила цветок и улетела',
      bearLeaves: 'Медведь дошёл до верхушки и ушёл: улья на дереве нет',
      hungryDone: '{what} уходит с дерева',
      bearKilled: 'Змея убила медведя',
      bearEatsHoney: 'Медведь съел мёд из улья',
      bearSweeps: 'Медведь смёл всё на клетке',
      eagleLeaves: 'Орёл улетел',
      redEggLaid: 'Кукушка отложила красное яйцо и улетела',
      chickReplacesEgg: 'Кукушонок выкинул чужое яйцо и занял гнездо',
      chickTakesNest: 'Кукушонок занял гнездо',
      chickGrows: 'Кукушонок вырос в кукушку',
      squirrelRepelled: 'Белку прогнали',
      hollowMade: 'Дятел выдолбил дупло',
      woodpeckerLeaves: 'Дятел улетел',
      nut: 'Белка добыла орех ({n} из 2)',
      nutsFall: 'Орехи упали на корень',
      debuff: 'Дебаф: {what}',
      debuffBack: '{what} не попадает на дерево ({why})',
      eagleTakes: 'Орёл забрал: {what}',
      eagleGuards: 'Орёл сел на верхушку на 2 хода',
      cuckooKicksEgg: 'Кукушка выкинула яйцо',
      cuckooTakesNest: 'Кукушка заняла гнездо',
      weather: 'Погода: {what}, {season} — {effect}',
      lightningBranch: 'Молния ударила в ветку',
      barkStripped: 'Молния сняла всю кору',
      fireBranches: 'Пожар охватил ветки у клетки ствола',
      sunPrune: 'Солнце: клетка ветки убрана',
      gameOver: '{result}',
    },
    help: `<h2>Цель</h2>
<p>Заполнить все 10 клеток ствола за 32 хода. Победа — сразу, как вырастет 10-я клетка. Если от ствола не осталось ни одной клетки — поражение.</p>
<h2>Ход</h2>
<ol><li>Ствол растёт на клетку сам — но не растёт, пока на дереве бобр, короед или гусеница либо идёт пожар.</li>
<li>На руку: 1 ветка и 2 бафа.</li>
<li>Вы кладёте карты (нажмите карту, потом место на дереве). На руке — не больше 4 карт.</li>
<li>Существа действуют в порядке появления.</li>
<li>Тянутся дебафы — вредители: весной и летом по два, с осени по три. Первые 2 хода тихие: дебафов и пожара нет.</li>
<li>Тянется погода; эффект зависит от сезона.</li></ol>
<h2>Защита</h2>
<p>Кора принимает удар вместо клетки ствола. Полные ветки (3 клетки) с обеих сторон защищают клетку от бобра и медведя: сначала теряется левая, потом правая. Лист защищает свою клетку ветки: вместо клетки уходит лист (сначала верхний). Если теряется вся ветка, клетки проверяются от ствола наружу: клетка с листом теряет лист и остаётся, первая клетка без листа теряется вместе со всем, что дальше.</p>
<h2>Помощники</h2>
<p>Дятел сразу съедает ближайшего короеда, потом по одному за ход, и делает дупло — в него можно посадить белку. Белка в дупле каждый ход приносит орех; 2 ореха падают на корень, прогоняют бобра, и на следующий ход из них вырастает куст. Трава сажается только на пустой корень и на следующий ход становится кустом; куст, положенный на траву, заменяет её. Куст задерживает бобра: бобр 2 раза грызёт куст, и куст пропадает. Пчела садится только на свободный цветок. Осенний дым до конца осени не пускает на дерево птиц, пчёл, дятлов и белок.</p>
<h2>Поле</h2>
<p>Новые вредители садятся на нижнюю клетку ствола; все, кто сидит у нижней клетки ствола, показаны в ряд под деревом («У ствола:», на клетке — стрелка с числом); нажмите на ряд, чтобы узнать, что они будут делать. Ходят они, когда вы закончите ход. Сезон виден по фону и по цвету клеток погоды.</p>
<h2>Опасности</h2>
<p>Бобр грызёт ствол снизу — дерево оседает. Улей и упавшие орехи прогоняют бобра, куст его задерживает. Медведь идёт к улью и сметает всё на пути. Змея кусает существ и ест яйца. Короед ест кору. Гусеницы едят листья и цветы и становятся бабочками. Голодный короед или гусеница (нечего есть) садится на низ ствола и на следующий ход грызёт нижнюю клетку; кора принимает укус. Весенний пожар со следующего хода жжёт ствол снизу 2 хода (дождь тушит раньше); кора принимает огонь. Кукушка подкладывает красное яйцо.</p>
<p>Нажмите на клетку без выбранной карты — увидите, что на ней.</p>`,
  },
  en: {
    title: 'Tree',
    turn: 'Turn',
    seasons: { spring: 'spring', summer: 'summer', autumn: 'autumn', winter: 'winter' },
    endTurn: 'End turn',
    discard: 'Discard',
    cancel: 'Cancel',
    newGame: 'New game',
    rules: 'Rules',
    fullscreen: 'Fullscreen',
    lang: 'RU',
    handOver: 'More than 4 cards in hand — discard the extra ones',
    pickTarget: 'Pick a spot on the tree',
    noTarget: 'This card has nowhere to go right now',
    choosePrune: 'Summer sun: pick an outer branch cell to remove',
    win: 'Victory! The trunk reached 10 cells.',
    lose: 'Defeat: 32 turns passed and the trunk did not grow.',
    loseNoTrunk: 'Defeat: not a single trunk cell is left.',
    decks: 'Decks',
    deckNames: { trunk: 'trunk', branch: 'branches', buff: 'buffs', debuff: 'debuffs', weather: 'weather', leaf: 'leaves' },
    effects: {
      wildfire: 'fire burning',
      smoke: 'smoke until end of autumn',
      fireRing: 'fire ring around the tree',
      snakeFast: 'snakes faster',
      birdBoost: 'birds ×2',
      pestBoost: 'beaver & bear ×2',
      frozen: 'snow: creatures will skip a turn',
      extra: 'sun: creatures will act twice',
    },
    seed: 'Game',
    log: 'Events',
    empty: 'Empty',
    cellInfo: 'On this cell',
    names: {
      trunk: 'Trunk', branch: 'Branch', leaf: 'Leaf', bird: 'Bird', woodpecker: 'Woodpecker', nest: 'Nest',
      flower: 'Flower', bee: 'Bee', bush: 'Bush', bark: 'Bark', grass: 'Grass', squirrel: 'Squirrel',
      hive: 'Beehive', snake: 'Snake', cuckoo: 'Cuckoo', beaver: 'Beaver', beetle: 'Bark beetle',
      caterpillarGreen: 'Green caterpillar', caterpillarBlack: 'Black caterpillar', bear: 'Bear',
      eagle: 'Eagle', rain: 'Rain', sun: 'Sun', wind: 'Wind', lightning: 'Lightning', wildfire: 'Fire',
      egg: 'Egg', redEgg: 'Red egg', chick: 'Cuckoo chick', butterfly: 'Butterfly', nutsFallen: 'Nuts',
      hollow: 'Hollow', nut: 'Nut',
    },
    desc: {
      branch: 'Start a branch next to any trunk cell or extend one outward, up to 3 cells.',
      leaf: 'Goes on top or under a branch cell. If the cell would be removed, the leaf goes instead.',
      bird: 'Sits on a branch. Builds a nest next turn. Hunts caterpillars.',
      woodpecker: 'Sits on top of the trunk. If there is a bark beetle, eats the nearest one at once, then one per turn. Makes a hollow at end of turn.',
      nest: 'On a branch cell. Next turn an egg appears; a bird hatches from it.',
      flower: 'Only on a free branch cell. Bees sit on flowers.',
      bee: 'Sits on a flower and pollinates the nearest one each turn. After 2 — a beehive to your hand.',
      bush: 'Grows on the root. A beaver spends 2 turns eating the bush before it starts on the trunk.',
      bark: 'On a trunk cell. Takes a hit instead of the cell.',
      grass: 'On an empty root (no bush). Becomes a bush next turn.',
      squirrel: 'Into a hollow. Brings a nut every turn. 2 nuts fall: bush, beaver flees.',
      hive: 'Only on a free branch cell. From next turn scares beavers for 4 turns. Bears go for it.',
    },
    weatherDesc: {
      'rain:spring': '+2 leaves to hand', 'rain:summer': '+1 branch to hand',
      'rain:autumn': 'Downpour washes away creatures and objects', 'rain:winter': 'Snow: creatures skip a turn',
      'sun:spring': '+1 flower and +1 leaf to hand', 'sun:summer': 'Remove one branch cell',
      'sun:autumn': 'Snakes crawl a cell faster', 'sun:winter': 'Creatures act twice',
      'wind:spring': 'Birds twice as likely', 'wind:summer': 'Beaver and bear twice as likely',
      'wind:autumn': 'Blows away leaves, nests, flowers, hives, smoke', 'wind:winter': 'Blows away all creatures',
      'lightning:spring': 'Thunder: all creatures but snakes leave', 'lightning:summer': 'Lightning knocks off a random branch',
      'lightning:autumn': 'Lightning knocks off a random branch', 'lightning:winter': 'Strips all bark',
      'wildfire:spring': 'From next turn fire burns the trunk from below for 2 turns (rain puts it out sooner)', 'wildfire:summer': 'Branches burn at 2 cells',
      'wildfire:autumn': 'Smoke: creatures cannot land on the tree', 'wildfire:winter': 'Fire ring: beaver, bear, snake stay away',
    },
    counts: {
      beaver: ['beaver', 'beavers'], beetle: ['bark beetle', 'bark beetles'], caterpillarGreen: ['green caterpillar', 'green caterpillars'],
      caterpillarBlack: ['black caterpillar', 'black caterpillars'], bird: ['bird', 'birds'], bee: ['bee', 'bees'], snake: ['snake', 'snakes'],
      bear: ['bear', 'bears'], eagle: ['eagle', 'eagles'], cuckoo: ['cuckoo', 'cuckoos'], chick: ['cuckoo chick', 'cuckoo chicks'],
      butterfly: ['butterfly', 'butterflies'], woodpecker: ['woodpecker', 'woodpeckers'], squirrel: ['squirrel', 'squirrels'],
      nest: ['nest', 'nests'], egg: ['egg', 'eggs'], redEgg: ['red egg', 'red eggs'], flower: ['flower', 'flowers'], hive: ['beehive', 'beehives'],
      leaf: ['leaf', 'leaves'], branch: ['branch', 'branches'], bark: ['bark', 'bark'], bush: ['bush', 'bushes'], grass: ['grass', 'grass'],
      times: ['time', 'times'],
    },
    pestDoingMany: {
      beaver: 'gnaw the trunk from below', beaverBush: 'eat the bush, then the trunk', beetle: 'eat bark',
      caterpillarGreen: 'eat leaves', caterpillarBlack: 'eat flowers', hungry: 'hungry — will gnaw the lowest trunk cell',
    },
    viaLine: {
      trunk: 'Lost with the trunk cell: {list}', branch: 'Lost with the branch cell: {list}', bush: 'Lost with the bush: {list}',
    },
    causeName: {
      beaver: 'beaver', bear: 'bear', fire: 'fire', lightning: 'lightning', sun: 'summer sun', beetle: 'hungry bark beetle',
      caterpillarGreen: 'hungry caterpillar', caterpillarBlack: 'hungry caterpillar', trunk: 'went with the trunk cell',
    },
    noWhy: {
      phase: 'it is not your turn', smoke: 'smoke until the end of autumn: no creature can land on the tree', branchesFull: 'all branches are full (3 cells) and no more branches can be started',
      leavesFull: 'every branch cell already has 2 leaves', noBranch: 'there is no branch cell on the tree', eagle: 'the eagle on top keeps birds away',
      branchesBusy: 'every branch cell is already taken', noFlower: 'there are no flowers on the tree', flowersBusy: 'every flower is taken (a bee or a black caterpillar)',
      barkFull: 'every trunk cell already has bark', bushExists: 'there is already a bush: only one is allowed, and grass only goes on an empty root', grassExists: 'grass is already growing on the root',
      noHollow: 'there is no hollow in the trunk (a woodpecker makes one)', hollowsBusy: 'every hollow already has a squirrel', none: '',
    },
    waitLabel: 'At the lowest trunk cell (they act when you end your turn)',
    waitShort: 'At trunk:',
    animSpeed: ['Animation off', 'Animation: normal', 'Animation: fast'],
    waitDoes: {
      bear: 'will climb to the beehive sweeping everything on the way; with no hive it reaches the top and leaves', woodpecker: 'will eat a bark beetle and make a hollow',
      snake: 'will crawl to the nearest creature and bite it (eats eggs)', cuckoo: 'will lay a red egg in a nest',
    },
    phases: {
      grow: 'Growth', deal: 'To hand', player: 'Your moves', creatures: 'Creatures',
      debuff: 'Debuffs', weather: 'Weather', end: 'End of turn',
    },
    pos: {
      trunk: 'trunk cell {row}', branchL: 'left branch at cell {row}', branchR: 'right branch at cell {row}',
      far: ', {n} from the trunk', root: 'root', bush: 'bush',
    },
    debuffDo: {
      snake: 'Bites creatures on its cell and eats eggs, then crawls to the nearest prey. Bites beavers too.',
      beaver: 'From next turn gnaws the trunk from below; with a bush it eats the bush for 2 turns first. A beehive scares it off.',
      beetle: 'Eats bark and moves down to the next bark; leaves when there is none.',
      caterpillarGreen: 'Will eat a leaf and become a butterfly a turn later. A bird eats it.',
      caterpillarBlack: 'Will eat a flower and become a butterfly a turn later. A bird eats it.',
      bear: 'Heads for a beehive and sweeps everything on its way (bark, leaves, creatures); with no hive it climbs to the top and leaves.',
      eagle: 'Takes a snake, beaver or bird; if there is none, guards the top for 2 turns against snakes and beavers.',
      cuckoo: 'Takes a free nest and plants a red egg — a cuckoo chick will hatch.',
      hungry: 'Nothing to eat: waits at the bottom of the trunk and gnaws the lowest trunk cell next turn (bark takes the bite).',
      noGrow: 'While a pest is on the tree, the trunk does not grow.',
    },
    pestDoing: {
      beaver: 'gnaws the trunk from below', beaverBush: 'eats the bush, then the trunk', beetle: 'eats bark',
      caterpillarGreen: 'eats leaves', caterpillarBlack: 'eats flowers', hungry: 'hungry — will gnaw the lowest trunk cell',
    },
    blockedBy: 'The trunk did not grow — a pest is in the way:',
    blockedFire: 'The trunk did not grow — the tree is on fire (only rain puts it out)',
    causeLine: {
      thunder: 'Thunder — left the tree: {list}', wind: 'Blown away: {list}', downpour: 'Washed away: {list}',
      fire: 'Burned: {list}', lightning: 'Fell with the branch: {list}', sun: 'Fell with the branch: {list}',
      bear: 'The bear swept away: {list}', beaver: 'Lost because of the beaver: {list}', beetle: 'Lost with the trunk cell: {list}',
      caterpillarGreen: 'Lost with the trunk cell: {list}', caterpillarBlack: 'Lost with the trunk cell: {list}',
      nothingToEat: 'Left — nothing to eat: {list}', noBark: 'Left — no bark left: {list}', noTrunk: 'Left — no trunk: {list}',
      noFlowers: 'Flew off — no flowers: {list}', lost: 'Left: {list}',
    },
    nobodyHit: 'Nobody on the tree was affected',
    trackFuture: 'Turn {n} ({season}): weather not drawn yet',
    trackPast: 'Turn {n} ({season}) — {what}: {effect}',
    why: { deal: 'deal', rain: 'rain', sun: 'sun', bee: 'bee', pest: 'a pest is on the tree', fire: 'the tree is on fire' },
    back: {
      smoke: 'smoke', fireRing: 'fire ring', eagle: 'eagle on top', noTrunk: 'no trunk',
      hive: 'beehive', noBark: 'no bark', nothingToEat: 'nothing to eat', noNest: 'no free nest', unknown: '',
    },
    ev: {
      grow: 'Trunk grew: {row} of 10',
      gain: 'To hand: {what} ({why})',
      play: 'Played: {what}',
      discard: 'Discarded: {what}',
      reshuffle: 'Deck "{deck}" reshuffled from discard',
      branchCellLost: 'A branch cell was lost ({by})',
      leafShield: 'A leaf went instead of its branch cell ({by})',
      trunkLost: 'A trunk cell was lost ({by}) — everything above sank by one',
      barkShield: 'Bark took the hit',
      branchShield: 'A full branch took the hit',
      autumnOver: 'Autumn is over: the smoke cleared',
      frozen: 'Snow: creatures skip their turn',
      extraMoves: 'Sun: creatures act twice',
      burn: 'Fire burns the lowest trunk cell',
      fireOut: 'The fire is out',
      fireBurnedOut: 'The fire burned out',
      fireStarts: 'A fire has started: from next turn it burns the trunk from below',
      growBlocked: 'The trunk did not grow: {why}',
      hungryArrives: '{what}: nothing to eat — settled at the bottom of the trunk',
      hungryBites: '{what} is hungry and gnaws the lowest trunk cell',
      eggLaid: 'An egg appeared in a nest',
      chickHatched: 'A cuckoo chick hatched from the red egg',
      bushGrown: 'A bush grew',
      hiveExpired: 'A beehive emptied and vanished',
      beeAppears: 'A bee appeared on the pollinated flower',
      birdHatched: 'A bird hatched',
      birdLost: 'The fledgling had nowhere to sit and flew off',
      nestBuilt: 'A bird built a nest',
      birdEats: 'A bird ate a caterpillar',
      woodpeckerEats: 'A woodpecker ate a bark beetle',
      pollinate: 'A bee pollinated a flower',
      hiveAppears: 'A beehive appeared',
      snakeEatsEgg: 'A snake ate an egg',
      snakeBites: 'A snake bit: {what}',
      eagleRepels: 'The eagle chased off a snake',
      snakeRests: 'The snake is digesting and skips a turn',
      beaverScared: 'The beaver got scared and ran',
      beaverEatsBush: 'The beaver gnaws the bush ({n} of 2; the bush is gone after the second)',
      beaverGnaws: 'The beaver gnaws the trunk',
      beetleEats: 'A bark beetle ate bark',
      metamorph: 'A caterpillar turned into a butterfly',
      caterpillarEats: '{what} ate',
      butterflyPollinates: 'A butterfly pollinated a flower and flew off',
      bearLeaves: 'The bear reached the top and left: there is no beehive',
      hungryDone: '{what} leaves the tree',
      bearKilled: 'A snake killed the bear',
      bearEatsHoney: 'The bear ate the honey',
      bearSweeps: 'The bear swept the cell clean',
      eagleLeaves: 'The eagle flew off',
      redEggLaid: 'The cuckoo laid a red egg and flew off',
      chickReplacesEgg: 'The cuckoo chick threw out an egg and took the nest',
      chickTakesNest: 'The cuckoo chick took a nest',
      chickGrows: 'The chick grew into a cuckoo',
      squirrelRepelled: 'The squirrel was chased off',
      hollowMade: 'A woodpecker made a hollow',
      woodpeckerLeaves: 'The woodpecker flew off',
      nut: 'The squirrel found a nut ({n} of 2)',
      nutsFall: 'The nuts fell onto the root',
      debuff: 'Debuff: {what}',
      debuffBack: '{what} cannot reach the tree ({why})',
      eagleTakes: 'The eagle took: {what}',
      eagleGuards: 'The eagle perched on top for 2 turns',
      cuckooKicksEgg: 'The cuckoo threw out an egg',
      cuckooTakesNest: 'The cuckoo took a nest',
      weather: 'Weather: {what}, {season} — {effect}',
      lightningBranch: 'Lightning struck a branch',
      barkStripped: 'Lightning stripped all bark',
      fireBranches: 'Fire caught the branches at a trunk cell',
      sunPrune: 'Sun: a branch cell was removed',
      gameOver: '{result}',
    },
    help: `<h2>Goal</h2>
<p>Fill all 10 trunk cells within 32 turns. You win the moment the 10th cell grows. If no trunk cell is left, you lose.</p>
<h2>Turn</h2>
<ol><li>The trunk grows one cell by itself — but not while a beaver, bark beetle or caterpillar is on the tree, or while it is on fire.</li>
<li>You get 1 branch and 2 buffs.</li>
<li>Play cards (tap a card, then a spot on the tree). Keep at most 4 cards in hand.</li>
<li>Creatures act in order of arrival.</li>
<li>Debuffs (pests) are drawn: two in spring and summer, three from autumn on. The first 2 turns are calm: no debuffs and no fire.</li>
<li>A weather card is drawn; its effect depends on the season.</li></ol>
<h2>Protection</h2>
<p>Bark takes a hit instead of a trunk cell. Full branches (3 cells) on both sides protect a cell from beavers and bears: the left one goes first, then the right. A leaf protects its branch cell: the leaf goes instead of the cell (top leaf first). When a whole branch is lost, cells are checked from the trunk outward: a cell with a leaf loses the leaf and stays, the first cell without one is lost with everything beyond it.</p>
<h2>Helpers</h2>
<p>The woodpecker eats the nearest bark beetle at once, then one per turn, and makes a hollow where a squirrel can live. A squirrel in a hollow brings a nut every turn; 2 nuts fall onto the root, scare a beaver off, and next turn grow into a bush. Grass only goes on an empty root and turns into a bush next turn; a bush played on grass replaces it. The bush holds a beaver back: the beaver gnaws it twice and the bush is gone. A bee only lands on a free flower. Autumn smoke keeps birds, bees, woodpeckers and squirrels off the tree until the end of autumn.</p>
<h2>Board</h2>
<p>New pests land on the lowest trunk cell; everyone at the lowest trunk cell is shown in a row under the tree (“At trunk:”, the cell shows an arrow with a count); tap the row to see what they will do. They act when you end your turn. The season shows in the background and in the colour of the weather cells.</p>
<h2>Dangers</h2>
<p>The beaver gnaws the trunk from below and the tree sinks. A beehive and fallen nuts scare it off; a bush holds it up. The bear heads for a beehive and sweeps everything on its way. Snakes bite creatures and eat eggs. Bark beetles eat bark. Caterpillars eat leaves and flowers and become butterflies. A hungry bark beetle or caterpillar (nothing to eat) settles at the bottom of the trunk and gnaws the lowest cell next turn; bark takes the bite. Spring fire burns the trunk from below for 2 turns from the next turn (rain puts it out sooner); bark takes the fire. The cuckoo plants a red egg.</p>
<p>Tap a cell with no card selected to see what is on it.</p>`,
  },
};

export function detectLang() {
  const saved = typeof localStorage !== 'undefined' && localStorage.getItem('tree-lang');
  if (saved === 'ru' || saved === 'en') return saved;
  const nav = (typeof navigator !== 'undefined' && navigator.language) || 'ru';
  return /^(ru|uk|be|kk)/i.test(nav) ? 'ru' : 'en';
}

// «3 бобра», «2 beavers»; при n = 1 — просто название.
export function countPhrase(lang, what, n) {
  const S = STRINGS[lang];
  const f = S.counts[what];
  if (n === 1 || !f) return n === 1 ? S.names[what] || what : `${n} × ${S.names[what] || what}`;
  if (lang === 'en') return `${n} ${f[1]}`;
  const m10 = n % 10;
  const m100 = n % 100;
  const form = m10 === 1 && m100 !== 11 ? f[0] : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? f[1] : f[2];
  return `${n} ${form}`;
}

export function fmt(template, params) {
  return template.replace(/\{(\w+)\}/g, (_, k) => (params[k] ?? ''));
}

// Текст события лога или null, если событие в лог не выводится.
export function eventText(lang, e) {
  const S = STRINGS[lang];
  if (e.type === 'removed' || e.type === 'branchPlaced') return null;
  if (e.type === 'gain' && e.why === 'deal') return null; // раздачу показываем одной строкой в UI
  const tpl = e.type === 'fireOut' && e.cause === 'burnedOut' ? S.ev.fireBurnedOut : S.ev[e.type];
  if (!tpl) return null;
  const name = (t) => S.names[t] || t || '';
  const params = {
    ...e,
    what: name(e.what),
    why: e.type === 'debuffBack' ? S.back[e.why] ?? e.why : S.why[e.why] ?? e.why,
    deck: S.deckNames[e.deck] || e.deck,
    season: e.season ? S.seasons[e.season] : '',
    effect: e.type === 'weather' ? S.weatherDesc[`${e.what === undefined ? '' : e.what}:${e.season}`] : '',
    result: e.result === 'win' ? S.win : e.reason === 'noTrunk' ? S.loseNoTrunk : S.lose,
    by: e.via === 'trunk' ? S.causeName.trunk : S.causeName[e.cause] || S.names[e.cause] || e.cause || '',
  };
  if (e.type === 'weather') params.effect = S.weatherDesc[`${e.what}:${e.season}`];
  return fmt(tpl, params);
}
