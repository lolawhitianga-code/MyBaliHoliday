const COLS = 10;
const ROWS = 15;
const GRASS_ROWS = 12;

const seq = (prefix, n) => Array.from({ length: n }, (_, i) => prefix + (i + 1));

const IMAGE_NAMES = [
  ...['warrior', 'archer', 'smasher', 'chief'].flatMap(u => [u + '-orange', u + '-dark']),
  'woodcutter', 'stonecutter',
  ...seq('fale-', 5), ...seq('woodcutter-', 3), ...seq('quarry-', 3), ...seq('store-', 3),
  ...seq('camp-', 3), ...seq('tower-', 3), ...seq('thrower-', 3),
  ...['wall', 'pa'].flatMap(s => [1, 2, 3].flatMap(n => [`${s}-${n}-post`, `${s}-${n}-straight`])),
  'spikes', 'spikes-sprung', 'shark-bite', 'rubble', 'palm', 'palm-chopped', 'rock-big', 'rock-small',
  'kumara-basket', 'drum',
  'ground-grass-samoa', 'ground-grass-tonga', 'ground-grass-aotearoa', 'ground-sand',
  'ground-beach-edge', 'ground-sea', 'moat', 'moat-empty',
  'canoe', 'fale-flag-orange', 'fale-flag-dark',
  'arrow', 'spear', 'boulder', 'hit-spark', 'dust-puff', 'wood-chips', 'stone-chips', 'heal-plus',
  'fire-torch', 'target',
  ...['fale', 'woodcutter', 'quarry', 'store', 'camp', 'tower', 'thrower', 'wall', 'spikes', 'moat',
    'build', 'upgrade', 'army', 'raid', 'defend', 'lock', 'star', 'star-empty', 'wood', 'stone',
    'warrior', 'archer', 'smasher', 'chief'].map(n => 'icon-' + n),
  'title', 'win', 'lose', 'the-end', 'map-pacific', 'raid-incoming', 'voyage-scene',
  'region-samoa', 'region-tonga', 'region-aotearoa', 'region-australia-locked',
  'tribe-manono-fishers', 'tribe-savaii-lava-clan', 'tribe-great-chief-upolu',
  'tribe-haapai-reef-clan', 'tribe-vavau-hawks', 'tribe-tongatapu-stone-fale',
  'tribe-waikato-river-pa', 'tribe-northland-hill-pa', 'tribe-te-pa-nui'
];

const UNITS = {
  warrior: { name: 'Warrior', hp: 120, dmg: 14, cd: 0.8, speed: 2, range: 0.85, bm: 1, food: 12, time: 4, house: 1, camp: 1 },
  archer: { name: 'Archer', hp: 60, dmg: 9, cd: 1, speed: 2, range: 4, bm: 0.8, food: 18, time: 6, house: 1, camp: 2 },
  smasher: { name: 'Smasher', hp: 320, dmg: 26, cd: 1.6, speed: 1.3, range: 0.85, bm: 3, food: 45, time: 10, house: 3, camp: 3 },
  chief: { name: 'Chief', hp: 400, dmg: 28, cd: 0.9, speed: 2.2, range: 0.85, bm: 1, food: 0, time: 0, house: 0, camp: 1 }
};

const CAMP_CAP = [12, 24, 36];
const CAMP_MULT = [1, 1.25, 1.6];
const STORE_CAP = [0, 800, 2000, 4000];
const STORE_FOOD = [0, 0.5, 1, 1.8];
const BASE_CAP = 500;
const WORKERS = { woodcutter: [2, 3, 4], quarry: [1, 2, 3] };
const TRIP_YIELD = 10;
const CHIEF_REST = 30;

const TURRET = {
  tower: { dmg: [20, 32, 50], range: [5, 5.5, 6], min: 0, cd: 1 },
  thrower: { dmg: [36, 56, 90], range: [7, 7.5, 8], min: 2.5, cd: 3.6 }
};
const SPIKE_DMG = 120;
const SHARK_DMG = 80;
const SHARK_RECHARGE = 8;

const BUILD = {
  fale: {
    name: "Chief's Fale", icon: 'icon-fale', size: 2, max: 5, hp: [2800, 4900, 7700, 11200, 15800],
    cost: [[0, 0], [300, 200], [800, 600], [1800, 1400], [3600, 2800]], time: [0, 15, 25, 35, 40],
    desc: 'Your village hall. Upgrading it unlocks higher levels and more buildings.'
  },
  woodcutter: {
    name: 'Woodcutter Hut', icon: 'icon-woodcutter', size: 2, max: 3, hp: [1000, 1750, 2600],
    cost: [[80, 30], [250, 120], [600, 350]], time: [6, 15, 25], limit: [1, 1, 2, 2, 2],
    desc: 'Woodcutters chop palms and carry logs home. Higher levels bring more workers.'
  },
  quarry: {
    name: 'Quarry', icon: 'icon-quarry', size: 2, max: 3, hp: [1000, 1750, 2600],
    cost: [[80, 30], [250, 120], [600, 350]], time: [6, 15, 25], limit: [1, 1, 2, 2, 2],
    desc: 'Stonecutters break rocks and carry stone home. Higher levels bring more workers.'
  },
  store: {
    name: 'Store', icon: 'icon-store', size: 2, max: 3, hp: [1000, 1750, 2600],
    cost: [[120, 60], [400, 250], [1100, 800]], time: [6, 15, 25], limit: [1, 1, 2, 2, 3],
    desc: 'Holds more wood, stone and food, and grows kumara for your army.'
  },
  camp: {
    name: 'Training Camp', icon: 'icon-camp', size: 2, max: 3, hp: [1000, 1750, 2600],
    cost: [[150, 100], [600, 450], [1500, 1100]], time: [10, 25, 40], limit: [1, 1, 1, 1, 1],
    desc: 'Trains your army. Level 2 unlocks archers, level 3 smashers, and every level makes them stronger.'
  },
  tower: {
    name: 'Lookout Tower', icon: 'icon-tower', size: 2, max: 3, hp: [1400, 2300, 3300],
    cost: [[120, 80], [400, 300], [1000, 700]], time: [8, 18, 30], limit: [1, 2, 3, 4, 5],
    desc: 'Throws spears at raiders in range.'
  },
  thrower: {
    name: 'Boulder Thrower', icon: 'icon-thrower', size: 2, max: 3, hp: [1200, 1900, 2800],
    cost: [[200, 160], [600, 450], [1400, 1000]], time: [10, 20, 32], limit: [0, 1, 1, 2, 3],
    desc: 'Lobs boulders that splash groups of raiders. Cannot hit anyone too close.'
  },
  wall: {
    name: 'Wall', icon: 'icon-wall', size: 1, max: 3, hp: [500, 1000, 1800],
    cost: [[8, 6], [20, 16], [50, 40]], time: [2, 3, 4], limit: [10, 25, 40, 60, 80],
    desc: 'Blocks the way. Raiders must go around or smash through.'
  },
  spikes: {
    name: 'Spike Trap', icon: 'icon-spikes', size: 1, max: 1, hp: [1],
    cost: [[20, 30]], time: [2], limit: [3, 6, 10, 14, 18],
    desc: 'Hidden from raiders. Hurts the first one to step on it, then resets after the fight.'
  },
  moat: {
    name: 'Moat', icon: 'icon-moat', size: 1, max: 1, hp: [1],
    cost: [[10, 20]], time: [2], limit: [4, 8, 14, 20, 28],
    desc: 'Slows anyone wading through it, and a shark bites them.'
  },
  torch: {
    name: 'Fire Torch', icon: 'fire-torch', size: 1, max: 1, hp: [1],
    cost: [[5, 0]], time: [1], limit: [10, 10, 10, 10, 10],
    desc: 'Just for fun. Looks great at night.'
  }
};

const BUILD_ORDER = ['woodcutter', 'quarry', 'store', 'camp', 'tower', 'thrower', 'wall', 'spikes', 'moat', 'torch'];
const MULTI_PLACE = ['wall', 'spikes', 'moat', 'torch'];
const UNTARGETED = ['wall', 'spikes', 'moat', 'torch'];

const LETTERS = { F: 'fale', T: 'tower', H: 'thrower', S: 'store', W: 'woodcutter', Q: 'quarry', C: 'camp' };
const SINGLES = { w: 'wall', '^': 'spikes', '~': 'moat', t: 'torch', p: 'palm', r: 'rock' };

const REGIONS = [
  { id: 'samoa', name: 'Samoa', banner: 'region-samoa', ground: 'ground-grass-samoa', style: 'wall', pos: [79, 24], tribes: ['manono', 'savaii', 'upolu'] },
  { id: 'tonga', name: 'Tonga', banner: 'region-tonga', ground: 'ground-grass-tonga', style: 'wall', pos: [58, 40], tribes: ['haapai', 'vavau', 'tongatapu'] },
  { id: 'aotearoa', name: 'Aotearoa', banner: 'region-aotearoa', ground: 'ground-grass-aotearoa', style: 'pa', pos: [44, 60], tribes: ['waikato', 'northland', 'tepanui'] }
];

const TRIBES = {
  manono: {
    name: 'Manono Fishers', img: 'tribe-manono-fishers', m: 0.6, rec: 8,
    lv: { F: 1, S: 1, W: 1 }, wl: 1, loot: [150, 100, 80],
    map: [
      'p.......p.',
      '..........',
      '...FF.WW..',
      '...FF.WW..',
      '.p........',
      '..SS..w.w.',
      '..SS......',
      '..........',
      'w.w....p..',
      '..........',
      '..t....t..',
      '..........'
    ],
    def: [['warrior', 4, 5], ['warrior', 6, 4]]
  },
  savaii: {
    name: "Savai'i Lava Clan", img: 'tribe-savaii-lava-clan', m: 0.8, rec: 12,
    lv: { F: 1, T: 1, S: 1, Q: 1, C: 1 }, wl: 1, loot: [300, 220, 150],
    map: [
      'r.......r.',
      '..wwwwww..',
      '..wFFTTw..',
      '..wFFTTw..',
      '..ww..ww..',
      '.SS....QQ.',
      '.SS....QQ.',
      '..........',
      '....CC....',
      '....CC....',
      '..^....^..',
      '..........'
    ],
    def: [['warrior', 4, 5], ['warrior', 5, 5], ['archer', 4, 7]]
  },
  upolu: {
    name: 'Great Chief of Upolu', img: 'tribe-great-chief-upolu', m: 1, rec: 15,
    lv: { F: 2, T: 1, S: 1, C: 1, W: 1 }, wl: 2, loot: [500, 400, 250],
    map: [
      '..........',
      '.wwwwwwww.',
      '.wFF..TTw.',
      '.wFF..TTw.',
      '.w......w.',
      '.wTT..SSw.',
      '.wTT..SSw.',
      '.ww....ww.',
      '..~~..~~..',
      '.^......^.',
      '..CC..WW..',
      '..CC..WW..'
    ],
    def: [['chief', 4, 4], ['warrior', 3, 4], ['warrior', 6, 4], ['archer', 4, 5], ['archer', 5, 5], ['warrior', 4, 8]]
  },
  haapai: {
    name: "Ha'apai Reef Clan", img: 'tribe-haapai-reef-clan', m: 1, rec: 16,
    lv: { F: 2, T: 1, S: 1, Q: 1 }, wl: 2, loot: [700, 550, 300],
    map: [
      'r.......r.',
      '..wwwwww..',
      '..wFFTTw..',
      '..wFFTTw..',
      '..w....w..',
      '..wSS..wQQ',
      '..wSS..wQQ',
      '..ww..ww..',
      '.~~~..~~~.',
      '.^.TT...^.',
      '...TT.....',
      '..........'
    ],
    def: [['warrior', 4, 4], ['warrior', 5, 4], ['warrior', 4, 8], ['archer', 3, 4], ['archer', 6, 4]]
  },
  vavau: {
    name: "Vava'u Hawks", img: 'tribe-vavau-hawks', m: 1.1, rec: 30,
    lv: { F: 3, T: 2, H: 1, S: 2, C: 1, Q: 1 }, wl: 2, loot: [950, 750, 400],
    map: [
      '..........',
      '.wwwwwwww.',
      '.wHH..TTw.',
      '.wHH..TTw.',
      '.w..FF..w.',
      '.w..FF..w.',
      '.wSS....w.',
      '.wSS....w.',
      '.ww.~~.ww.',
      '..^.~~.^..',
      '.CC.....QQ',
      '.CC.....QQ'
    ],
    def: [['archer', 3, 4], ['archer', 6, 4], ['archer', 3, 8], ['archer', 6, 9], ['warrior', 4, 6], ['warrior', 5, 6], ['warrior', 3, 9]]
  },
  tongatapu: {
    name: 'Tongatapu Stone Fale', img: 'tribe-tongatapu-stone-fale', m: 0.9, rec: 38,
    lv: { F: 3, T: 2, H: 1, S: 2, C: 2 }, wl: 3, loot: [1400, 1100, 600],
    map: [
      '.~......~.',
      '.wwwwwwww.',
      '.wTT..HHw.',
      '.wTT..HHw.',
      '.w..FF..w.',
      '.w..FF..w.',
      '.wHH..TTw.',
      '.wHH..TTw.',
      '.ww....ww.',
      '.~^....^~.',
      '..SS..CC..',
      '..SS..CC..'
    ],
    def: [['chief', 3, 4], ['smasher', 4, 8], ['warrior', 6, 4], ['warrior', 3, 5], ['warrior', 6, 5], ['archer', 3, 8], ['archer', 6, 8]]
  },
  waikato: {
    name: 'Waikato River Pā', img: 'tribe-waikato-river-pa', m: 1.25, rec: 36,
    lv: { F: 3, T: 2, H: 1, S: 2, Q: 2 }, wl: 2, loot: [1800, 1400, 700],
    map: [
      '~~........',
      '.wwwwwwww.',
      '.wFF..TTw.',
      '.wFF..TTw.',
      '.w......w.',
      '.wSS..QQw.',
      '.wSS..QQw.',
      '.ww....ww.',
      '~~~^..^~~~',
      '..HH..HH..',
      '..HH..HH..',
      '..........'
    ],
    def: [['warrior', 3, 4], ['warrior', 6, 4], ['warrior', 4, 7], ['warrior', 5, 7], ['archer', 4, 4], ['archer', 5, 4], ['archer', 4, 8]]
  },
  northland: {
    name: 'Northland Hill Pā', img: 'tribe-northland-hill-pa', m: 1.3, rec: 55,
    lv: { F: 4, T: 2, H: 2, S: 3, C: 2 }, wl: 3, loot: [2400, 1900, 900],
    map: [
      '..........',
      '.wwwwwwww.',
      '.wTT..TTw.',
      '.wTT..TTw.',
      '.w..FF..w.',
      '.w..FF..w.',
      '.wHH..HHw.',
      '.wHH..HHw.',
      '.ww^..^ww.',
      '.~~.^^.~~.',
      '..SS..CC..',
      '..SS..CC..'
    ],
    def: [['chief', 3, 4], ['warrior', 6, 4], ['warrior', 4, 8], ['warrior', 5, 8], ['archer', 4, 7], ['archer', 5, 7], ['archer', 3, 5], ['smasher', 6, 5]]
  },
  tepanui: {
    name: 'Te Pā Nui', img: 'tribe-te-pa-nui', m: 1.35, rec: 66,
    lv: { F: 5, T: 3, H: 2, S: 3, C: 3, Q: 3 }, wl: 3, loot: [4000, 3200, 1500],
    map: [
      '.~......~.',
      'wwwwwwwwww',
      'wTT.FF.TTw',
      'wTT.FF.TTw',
      'w........w',
      'wHH.SS.HHw',
      'wHH.SS.HHw',
      'w........w',
      'www.^^.www',
      '.~~.^^.~~.',
      '..CC..QQ..',
      '..CC..QQ..'
    ],
    def: [['chief', 4, 4], ['smasher', 5, 4], ['smasher', 4, 7], ['warrior', 2, 4], ['warrior', 7, 4], ['warrior', 3, 7], ['warrior', 6, 7], ['archer', 3, 4], ['archer', 6, 4], ['archer', 5, 7]]
  }
};
