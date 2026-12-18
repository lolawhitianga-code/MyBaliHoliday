const SAVE_KEY = 'tribal-troubles-save';
const TOP = 52;
const BOTTOM = 92;
const FEET = 0.3;
const GHOST_IMG = { wall: 'wall-1-post', spikes: 'spikes', moat: 'moat', torch: 'fire-torch' };
const OFFLINE_RATE = 0.6;
const BATTLE_TIME = 180;
const DEFENCE_TIME = 90;

const $ = id => document.getElementById(id);
const cv = $('cv');
const ctx = cv.getContext('2d');
const IMG = {};
const src = name => 'img/' + name + '.webp';
const now = () => Date.now();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const hyp = Math.hypot;

let S;
let hasSave = false;
let V;
let B = null;
let mode = 'title';
let view = { W: 0, H: 0, T: 1, ox: 0, oy: TOP, dpr: 1 };
let audio = null;
let hiddenAt = 0;
let toastTimer = 0;
let result = null;

function freshSave() {
  const mk = (id, type, x, y) => ({ id, type, x, y, lvl: 1, up: 0, until: 0, dur: 0 });
  return {
    v: 1,
    at: now(),
    res: { wood: 300, stone: 200, food: 150 },
    nextId: 5,
    blds: [mk(1, 'fale', 4, 3), mk(2, 'woodcutter', 1, 2), mk(3, 'quarry', 7, 2), mk(4, 'store', 7, 5)],
    props: [
      { k: 'palm', x: 0, y: 5, until: 0 }, { k: 'palm', x: 3, y: 1, until: 0 }, { k: 'palm', x: 1, y: 7, until: 0 },
      { k: 'palm', x: 5, y: 8, until: 0 }, { k: 'palm', x: 8, y: 9, until: 0 }, { k: 'palm', x: 0, y: 10, until: 0 },
      { k: 'rock', x: 9, y: 4, until: 0, uses: 0 }, { k: 'rock', x: 9, y: 1, until: 0, uses: 0 },
      { k: 'rock', x: 6, y: 8, until: 0, uses: 0 }
    ],
    army: { warrior: 0, archer: 0, smasher: 0 },
    queue: [],
    trainEnd: 0,
    chiefRest: 0,
    stars: {},
    raids: 0,
    pendingDefence: false,
    endSeen: false,
    tut: {},
    sound: true
  };
}

function loadSave() {
  const raw = localStorage.getItem(SAVE_KEY);
  if (!raw) return null;
  let data;
  try {
    data = JSON.parse(raw);
  } catch (e) {
    return null;
  }
  return data && data.v === 1 ? data : null;
}

function save() {
  S.at = now();
  localStorage.setItem(SAVE_KEY, JSON.stringify(S));
}

const faleLvl = () => S.blds.find(b => b.type === 'fale').lvl;
const countOf = type => S.blds.filter(b => b.type === type).length;
const limitOf = type => BUILD[type].limit[faleLvl() - 1];
const maxLvl = type => (type === 'fale' ? 5 : Math.min(BUILD[type].max, Math.ceil(faleLvl() * 0.6)));
const campB = () => S.blds.find(b => b.type === 'camp' && b.lvl > 0);
const campMult = () => CAMP_MULT[campB().lvl - 1];
const capOf = () => BASE_CAP + S.blds.reduce((n, b) => n + (b.type === 'store' ? STORE_CAP[b.lvl] : 0), 0);
const foodRate = () => S.blds.reduce((n, b) => n + (b.type === 'store' ? STORE_FOOD[b.lvl] : 0), 0);
const workerCount = type => S.blds.reduce((n, b) => n + (b.type === type && b.lvl > 0 ? WORKERS[type][b.lvl - 1] : 0), 0);
const totalArmy = () => S.army.warrior + S.army.archer + S.army.smasher;
const starsTotal = () => Object.values(S.stars).reduce((n, v) => n + v, 0);
const canAfford = (w, s) => S.res.wood >= w && S.res.stone >= s;
const bsize = type => BUILD[type].size;

function housing() {
  return ['warrior', 'archer', 'smasher'].reduce((n, t) => n + (S.army[t] + S.queue.filter(q => q === t).length) * UNITS[t].house, 0);
}

function addRes(k, n) {
  S.res[k] = Math.max(S.res[k], Math.min(capOf(), S.res[k] + n));
}

function catchUp(sec) {
  sec = Math.min(sec, 7200);
  addRes('wood', workerCount('woodcutter') * OFFLINE_RATE * sec);
  addRes('stone', workerCount('quarry') * OFFLINE_RATE * sec);
  addRes('food', foodRate() * sec);
}

function occupied(x, y, ignore) {
  return S.blds.some(b => b !== ignore && x >= b.x && x < b.x + bsize(b.type) && y >= b.y && y < b.y + bsize(b.type)) ||
    S.props.some(p => p.x === x && p.y === y) ||
    (V.drum !== null && V.drum.x === x && V.drum.y === y);
}

function canPlace(type, x, y, ignore) {
  const s = bsize(type);
  if (x < 0 || y < 0 || x + s > COLS || y + s > GRASS_ROWS) return false;
  for (let i = 0; i < s; i++) for (let j = 0; j < s; j++) if (occupied(x + i, y + j, ignore)) return false;
  return true;
}

function layoutChanged() {
  V.drum = null;
  const c = campB();
  if (c) {
    const spots = [[c.x - 1, c.y + 1], [c.x + 2, c.y + 1], [c.x - 1, c.y], [c.x + 2, c.y], [c.x, c.y + 2], [c.x + 1, c.y + 2], [c.x, c.y - 1], [c.x + 1, c.y - 1]];
    const spot = spots.find(([x, y]) => x >= 0 && x < COLS && y >= 0 && y < GRASS_ROWS && !occupied(x, y));
    V.drum = spot ? { x: spot[0], y: spot[1] } : null;
  }
}

function idleSpot() {
  const c = campB();
  return { x: clamp(rand(c.x - 1, c.x + 3), 0.5, COLS - 0.5), y: clamp(rand(c.y + 2.3, c.y + 3.6), 0.5, GRASS_ROWS - 0.2) };
}

function newIdle(type) {
  const p = idleSpot();
  return { type, team: 'o', img: type + '-orange', x: p.x, y: p.y, face: 1, fr: 0, anim: Math.random(), wait: rand(0, 2), tx: p.x, ty: p.y, walking: false };
}

function newWorker(b, i) {
  const kind = b.type === 'woodcutter' ? 'woodcutter' : 'stonecutter';
  return { kind, img: kind, hut: b.id, i, x: b.x + 1 + rand(-0.4, 0.4), y: b.y + 2, face: 1, fr: 0, anim: 0, state: 'idle', t: rand(0, 1.5), tx: 0, ty: 0, prop: null, swings: 0 };
}

function syncUnits() {
  const ws = [];
  for (const b of S.blds) {
    if ((b.type === 'woodcutter' || b.type === 'quarry') && b.lvl > 0) {
      for (let i = 0; i < WORKERS[b.type][b.lvl - 1]; i++) ws.push(V.workers.find(w => w.hut === b.id && w.i === i) || newWorker(b, i));
    }
  }
  V.workers = ws;
  const army = [];
  if (campB()) {
    for (const t of ['warrior', 'archer', 'smasher']) {
      const keep = V.army.filter(u => u.type === t).slice(0, S.army[t]);
      while (keep.length < S.army[t]) keep.push(newIdle(t));
      army.push(...keep);
    }
    army.push(V.army.find(u => u.type === 'chief') || newIdle('chief'));
  }
  V.army = army;
}

function addFx(fx) {
  fx.t = 0;
  (B || V).fx.push(fx);
}

function floatText(x, y, text, color) {
  addFx({ k: 'text', x, y, dur: 1.1, text, color });
}

function moveToward(u, tx, ty, speed, dt) {
  const dx = tx - u.x;
  const dy = ty - u.y;
  const d = hyp(dx, dy);
  if (d < 0.001) return true;
  const step = Math.min(d, speed * dt);
  u.x += (dx / d) * step;
  u.y += (dy / d) * step;
  if (Math.abs(dx) > 0.01) u.face = dx > 0 ? 1 : -1;
  return step >= d;
}

function updateWorker(w, dt) {
  w.anim += dt;
  w.t += dt;
  const hut = S.blds.find(b => b.id === w.hut);
  const wood = w.kind === 'woodcutter';
  if (w.state === 'idle') {
    w.fr = 0;
    if (w.t < 1) return;
    const spots = S.props.filter(p => p.k === (wood ? 'palm' : 'rock') && p.until <= now() && !V.claimed.has(p));
    if (!spots.length) {
      w.t = 0;
      return;
    }
    const home = { x: hut.x + 1, y: hut.y + 1 };
    w.prop = spots.reduce((a, p) => (hyp(p.x - home.x, p.y - home.y) < hyp(a.x - home.x, a.y - home.y) ? p : a));
    if (wood) V.claimed.add(w.prop);
    w.state = 'go';
    w.tx = w.prop.x + 0.5;
    w.ty = w.prop.y + 0.8;
  } else if (w.state === 'go') {
    w.fr = 1 + (Math.floor(w.anim * 6) % 2);
    if (moveToward(w, w.tx, w.ty, 1.7, dt)) {
      w.state = 'work';
      w.t = 0;
      w.swings = 0;
    }
  } else if (w.state === 'work') {
    const phase = Math.floor(w.t / 0.3);
    w.fr = 3 + (phase % 2);
    if (phase % 2 === 1 && phase > w.swings) {
      w.swings = phase;
      addFx({ k: 'img', img: wood ? 'wood-chips' : 'stone-chips', x: w.prop.x + 0.5, y: w.prop.y + 0.6, dur: 0.5, size: 0.8 });
      sfx('chop');
    }
    if (w.t >= 2.4) {
      if (wood) {
        w.prop.until = now() + 60000;
        V.claimed.delete(w.prop);
      } else {
        w.prop.uses++;
        if (w.prop.uses >= 3) {
          w.prop.uses = 0;
          w.prop.until = now() + 45000;
        }
      }
      w.state = 'back';
      w.tx = hut.x + 1;
      w.ty = hut.y + 2.1;
    }
  } else {
    w.fr = 5;
    if (moveToward(w, w.tx, w.ty, 1.5, dt)) {
      addRes(wood ? 'wood' : 'stone', TRIP_YIELD);
      floatText(w.x, w.y - 1, '+' + TRIP_YIELD, wood ? '#ffe9a8' : '#dfe6ee');
      w.state = 'idle';
      w.t = 0;
      w.prop = null;
    }
  }
}

function updateIdle(u, dt) {
  u.anim += dt;
  if (u.type === 'chief' && S.chiefRest > now()) {
    u.fr = 5;
    return;
  }
  if (u.walking) {
    u.fr = 1 + (Math.floor(u.anim * 6) % 2);
    if (moveToward(u, u.tx, u.ty, 0.9, dt)) {
      u.walking = false;
      u.wait = rand(1.5, 4.5);
    }
  } else {
    u.fr = 0;
    u.wait -= dt;
    if (u.wait <= 0) {
      const p = idleSpot();
      u.tx = p.x;
      u.ty = p.y;
      u.walking = true;
    }
  }
}

function finishBuild(b) {
  b.lvl = b.up;
  b.up = 0;
  b.until = 0;
  layoutChanged();
  syncUnits();
  addFx({ k: 'img', img: 'dust-puff', x: b.x + bsize(b.type) / 2, y: b.y + bsize(b.type) - 0.3, dur: 0.7, size: 1.6 });
  sfx('thud');
  save();
}

function tickVillage(dt) {
  const t = now();
  for (const b of S.blds) if (b.until && t >= b.until) finishBuild(b);
  addRes('food', foodRate() * dt);
  while (S.queue.length && t >= S.trainEnd) {
    S.army[S.queue.shift()]++;
    S.trainEnd = S.queue.length ? S.trainEnd + UNITS[S.queue[0]].time * 1000 : 0;
    syncUnits();
    save();
  }
  for (const w of V.workers) updateWorker(w, dt);
  for (const u of V.army) updateIdle(u, dt);
  V.fx = V.fx.filter(f => (f.t += dt) < f.dur);
  if (mode === 'village' && !V.alert) {
    V.defTimer += dt;
    if (V.defTimer > 300 && campB() && countOf('tower') > 0) {
      triggerAlert();
    }
  }
  if (V.alert) {
    V.alert.t += dt;
    if (V.alert.t - V.alert.beat >= 0.9) {
      V.alert.beat = V.alert.t;
      sfx('drum');
    }
    if (V.alert.t >= 5) startDefence();
  }
}

function startPlacing(type, moving) {
  closeSheet();
  V.place = { type, moving: moving || null, x: -5, y: -5, ok: false, down: false };
  show('village');
}

function placeCost(type) {
  return BUILD[type].cost[0];
}

function tryPlace() {
  const p = V.place;
  if (!p.ok) return;
  if (p.moving) {
    p.moving.x = p.x;
    p.moving.y = p.y;
    V.place = null;
    layoutChanged();
    save();
    show('village');
    return;
  }
  const [w, s] = placeCost(p.type);
  S.res.wood -= w;
  S.res.stone -= s;
  const dur = BUILD[p.type].time[0] * 1000;
  S.blds.push({ id: S.nextId++, type: p.type, x: p.x, y: p.y, lvl: 0, up: 1, until: now() + dur, dur });
  layoutChanged();
  sfx('thud');
  save();
  if (!MULTI_PLACE.includes(p.type) || !canAfford(...placeCost(p.type)) || countOf(p.type) >= limitOf(p.type)) {
    V.place = null;
    show('village');
  } else {
    p.ok = false;
  }
}

function startUpgrade(b) {
  const [w, s] = BUILD[b.type].cost[b.lvl];
  S.res.wood -= w;
  S.res.stone -= s;
  b.up = b.lvl + 1;
  b.dur = BUILD[b.type].time[b.lvl] * 1000;
  b.until = now() + b.dur;
  save();
}

function upgradeState(b) {
  if (b.until) return { ok: false, why: 'Busy' };
  if (b.lvl >= BUILD[b.type].max) return { ok: false, why: 'Max level' };
  if (b.lvl >= maxLvl(b.type)) {
    const need = [1, 2, 3, 4, 5].find(f => Math.ceil(f * 0.6) > b.lvl);
    return { ok: false, why: 'Needs Fale level ' + need };
  }
  const [w, s] = BUILD[b.type].cost[b.lvl];
  if (!canAfford(w, s)) return { ok: false, why: 'Not enough resources' };
  return { ok: true };
}

function train(type) {
  const u = UNITS[type];
  const c = campB();
  if (!c || c.lvl < u.camp || S.res.food < u.food || housing() + u.house > CAMP_CAP[c.lvl - 1]) return;
  S.res.food -= u.food;
  S.queue.push(type);
  if (S.queue.length === 1) S.trainEnd = now() + u.time * 1000;
  save();
}

function armyPower() {
  if (!campB()) return 0;
  const raw = S.army.warrior + S.army.archer * 1.1 + S.army.smasher * 3.2 + 4;
  return Math.round(raw * campMult());
}

function ensureGraphics() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = window.innerWidth;
  const H = window.innerHeight;
  cv.width = W * dpr;
  cv.height = H * dpr;
  const T = Math.min(W / COLS, (H - TOP - BOTTOM) / ROWS);
  view = { W, H, T, ox: (W - COLS * T) / 2, oy: TOP, dpr };
}

function parseLayout(tribe) {
  const blds = [];
  const props = [];
  const used = new Set();
  let id = 1;
  tribe.map.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (used.has(x + ',' + y)) return;
      if (LETTERS[ch]) {
        const type = LETTERS[ch];
        for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) used.add(x + i + ',' + (y + j));
        blds.push(battleBld(id++, type, x, y, tribe.lv[ch], 'd'));
      } else if (SINGLES[ch]) {
        const type = SINGLES[ch];
        if (type === 'palm' || type === 'rock') props.push({ k: type, x, y, until: 0 });
        else blds.push(battleBld(id++, type, x, y, type === 'wall' ? tribe.wl : 1, 'd'));
      }
    });
  });
  return { blds, props };
}

function battleBld(id, type, x, y, lvl, team) {
  const hp = BUILD[type].hp[lvl - 1];
  return { id, type, x, y, lvl, team, hp, max: hp, alive: true, cd: rand(0.5, 1.5), armed: true, ready: true, flash: 0 };
}

function newBattle(kind, ground, style) {
  return {
    kind, ground, style, t: 0, over: null, overT: 0, units: [], blds: [], props: [], proj: [], fx: [], pend: [],
    avail: { warrior: 0, archer: 0, smasher: 0, chief: 0 }, sel: null, nid: 1, destroyed: 0, total: 0,
    faleDown: false, guardAggro: 4.5, drum: null, cell: [], moatAt: {}, retreat: false
  };
}

function refreshGrid() {
  B.cell = new Array(COLS * ROWS).fill(null);
  B.moatAt = {};
  for (const b of B.blds) {
    if (b.type === 'moat') B.moatAt[b.y * COLS + b.x] = b;
    if (!b.alive || UNTARGETED.includes(b.type) && b.type !== 'wall') continue;
    const s = bsize(b.type);
    for (let i = 0; i < s; i++) for (let j = 0; j < s; j++) B.cell[(b.y + j) * COLS + b.x + i] = b;
  }
}

const countedBld = b => !UNTARGETED.includes(b.type);

function newUnit(type, team, x, y, role, m) {
  const st = UNITS[type];
  const hp = st.hp * m;
  const u = {
    id: B.nid++, type, team, role, x, y, hp, max: hp, m, cd: rand(0, 0.5), strike: 0, anim: Math.random(), st: 'idle',
    tgt: null, path: null, hit: null, tt: 0, pt: 0, face: team === 'o' ? 1 : -1, fr: 0, alpha: 1, koT: 0, healT: 0,
    img: type + (team === 'o' ? '-orange' : '-dark'), home: { x, y }, inReach: false, moving: false
  };
  B.units.push(u);
  return u;
}

function createRaid(tribeId) {
  const tribe = TRIBES[tribeId];
  const region = REGIONS.find(r => r.tribes.includes(tribeId));
  B = newBattle('raid', region.ground, region.style);
  B.tribeId = tribeId;
  const lay = parseLayout(tribe);
  B.blds = lay.blds;
  B.props = lay.props;
  B.total = B.blds.filter(countedBld).length;
  refreshGrid();
  for (const [type, x, y] of tribe.def) newUnit(type, 'd', x + 0.5, y + 0.5, 'guard', tribe.m);
  B.avail = { ...S.army, chief: S.chiefRest > now() ? 0 : 1 };
  B.mult = campMult();
  B.sel = ['warrior', 'archer', 'smasher', 'chief'].find(t => B.avail[t] > 0) || null;
}

function deploy(type, tx, ty) {
  B.avail[type]--;
  B.pend.push({ type, x: tx + 0.5, y: ty + 0.5, t: 0 });
  if (!B.avail[type]) B.sel = ['warrior', 'archer', 'smasher', 'chief'].find(t => B.avail[t] > 0) || null;
}

function raidMake() {
  const f = faleLvl();
  const n = 3 + 2 * (f - 1) + Math.min(4, S.raids >> 1);
  const m = Math.min(1.6, 0.7 + 0.1 * (f - 1) + 0.02 * S.raids);
  const list = [];
  for (let i = 0; i < n; i++) list.push(f >= 4 && i % 7 === 6 ? 'smasher' : f >= 2 && i % 3 === 2 ? 'archer' : 'warrior');
  return { list, m };
}

function createDefence() {
  B = newBattle('defend', REGIONS[0].ground, 'wall');
  B.guardAggro = 9;
  B.props = S.props.map(p => ({ k: p.k, x: p.x, y: p.y, until: p.until }));
  B.drum = V.drum;
  for (const b of S.blds) {
    if (b.lvl > 0) B.blds.push(battleBld(b.id, b.type, b.x, b.y, b.lvl, 'o'));
  }
  B.total = B.blds.filter(countedBld).length;
  refreshGrid();
  const m = campMult();
  for (const u of V.army) {
    if (u.type === 'chief' && S.chiefRest > now()) continue;
    newUnit(u.type, 'o', clamp(Math.floor(u.x), 0, COLS - 1) + 0.5, clamp(Math.floor(u.y), 0, GRASS_ROWS - 1) + 0.5, 'guard', m);
  }
  const raid = raidMake();
  raid.list.forEach((type, i) => B.pend.push({ type, x: 0.5 + ((i * 3 + 1) % COLS), y: 12.5 + (i % 3), t: -i * 0.5, dark: true, m: raid.m }));
}

function distRect(x, y, b) {
  const s = bsize(b.type);
  return hyp(Math.max(b.x - x, 0, x - (b.x + s)), Math.max(b.y - y, 0, y - (b.y + s)));
}

const isBld = t => t.lvl !== undefined && t.role === undefined;
const validTgt = t => t !== null && (isBld(t) ? t.alive : t.st !== 'ko');

function dist(u, t) {
  return isBld(t) ? distRect(u.x, u.y, t) : hyp(t.x - u.x, t.y - u.y);
}

function inReach(px, py, t, reach) {
  return (isBld(t) ? distRect(px, py, t) : hyp(t.x - px, t.y - py)) <= reach;
}

function findPath(u, t, reach) {
  const N = COLS * ROWS;
  const sx = clamp(Math.floor(u.x), 0, COLS - 1);
  const sy = clamp(Math.floor(u.y), 0, ROWS - 1);
  const d = new Float32Array(N).fill(Infinity);
  const prev = new Int16Array(N).fill(-1);
  const done = new Uint8Array(N);
  d[sy * COLS + sx] = 0;
  const wallCost = u.type === 'smasher' ? 3 : 10;
  for (;;) {
    let c = -1;
    let best = Infinity;
    for (let i = 0; i < N; i++) if (!done[i] && d[i] < best) { best = d[i]; c = i; }
    if (c < 0) return null;
    done[c] = 1;
    const cx = c % COLS;
    const cy = (c / COLS) | 0;
    if (!B.cell[c] && inReach(cx + 0.5, cy + 0.5, t, reach)) {
      const path = [];
      for (let i = c; prev[i] >= 0; i = prev[i]) path.unshift({ x: i % COLS, y: (i / COLS) | 0 });
      return path;
    }
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const nx = cx + dx;
        const ny = cy + dy;
        if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
        const ni = ny * COLS + nx;
        const cl = B.cell[ni];
        if (cl && cl.type !== 'wall') continue;
        let cost = cl ? (cl.team === u.team ? 1 : wallCost) : 1;
        if (B.moatAt[ni]) cost += 1.2;
        if (dx && dy) {
          if (B.cell[cy * COLS + nx] || B.cell[ny * COLS + cx]) continue;
          cost *= 1.41;
        }
        if (d[c] + cost < d[ni]) {
          d[ni] = d[c] + cost;
          prev[ni] = c;
        }
      }
    }
  }
}

function pickTarget(u) {
  const st = UNITS[u.type];
  const foes = B.units.filter(f => f.team !== u.team && f.st !== 'ko');
  let best = null;
  let bd = u.role === 'guard' ? B.guardAggro : st.range > 2 ? st.range + 0.5 : 1.6;
  for (const f of foes) {
    const d = hyp(f.x - u.x, f.y - u.y);
    if (d < bd) { bd = d; best = f; }
  }
  if (!best && u.role === 'attack') {
    bd = Infinity;
    for (const b of B.blds) {
      if (b.team === u.team || !b.alive || UNTARGETED.includes(b.type)) continue;
      const d = distRect(u.x, u.y, b);
      if (d < bd) { bd = d; best = b; }
    }
  }
  if (!best) best = u.home;
  if (best !== u.tgt) u.path = null;
  u.tgt = best;
}

function hurt(t, amt) {
  if (isBld(t)) t.flash = 0.15;
  t.hp -= amt;
  if (t.hp > 0) return;
  if (isBld(t)) {
    t.alive = false;
    if (countedBld(t)) B.destroyed++;
    if (t.type === 'fale') B.faleDown = true;
    addFx({ k: 'img', img: 'dust-puff', x: t.x + bsize(t.type) / 2, y: t.y + bsize(t.type) - 0.4, dur: 0.8, size: 2 });
    sfx('thud');
    refreshGrid();
  } else {
    t.st = 'ko';
    if (t.type === 'chief' && t.team === 'o') B.chiefKo = true;
    t.koT = 0;
    t.tgt = null;
    t.path = null;
  }
}

function aimPoint(t) {
  return isBld(t) ? { x: t.x + bsize(t.type) / 2, y: t.y + bsize(t.type) / 2 } : { x: t.x, y: t.y - 0.1 };
}

function fireProjectile(kind, from, t, dmg, team, speed) {
  const a = aimPoint(t);
  B.proj.push({ kind, x: from.x, y: from.y, sx: from.x, sy: from.y, tgt: t, tx: a.x, ty: a.y, dmg, team, speed, t: 0, ang: 0 });
}

function strike(u, t) {
  const st = UNITS[u.type];
  u.cd = st.cd;
  u.strike = 0.22;
  const dmg = st.dmg * u.m * (isBld(t) ? st.bm : 1);
  if (st.range > 2) {
    fireProjectile('arrow', { x: u.x, y: u.y - 0.5 }, t, dmg, u.team, 9);
  } else {
    hurt(t, dmg);
    const a = aimPoint(t);
    addFx({ k: 'img', img: 'hit-spark', x: a.x, y: a.y, dur: 0.25, size: 0.8 });
    sfx('hit');
  }
}

function updateUnit(u, dt) {
  if (u.st === 'ko') {
    u.koT += dt;
    u.fr = 5;
    u.alpha = u.koT < 1.5 ? 1 : Math.max(0, 1 - (u.koT - 1.5) / 0.6);
    return;
  }
  const st = UNITS[u.type];
  u.anim += dt;
  u.cd = Math.max(0, u.cd - dt);
  u.strike = Math.max(0, u.strike - dt);
  u.tt -= dt;
  u.pt -= dt;
  if (u.tt <= 0 || !validTgt(u.tgt)) {
    pickTarget(u);
    u.tt = 0.4;
  }
  if (u.hit && !u.hit.alive) u.hit = null;
  const aim = u.hit || u.tgt;
  const reach = aim === u.home ? 0.2 : st.range;
  u.moving = false;
  u.inReach = false;
  if (dist(u, aim) <= reach) {
    if (aim !== u.home) {
      u.inReach = true;
      u.face = aimPoint(aim).x > u.x ? 1 : -1;
      if (u.cd <= 0) strike(u, aim);
    }
  } else {
    if (!u.path || u.pt <= 0) {
      u.path = findPath(u, aim === u.hit ? u.tgt : aim, aim === u.home ? 0.2 : st.range);
      u.pt = 0.5;
      u.hit = null;
    }
    if (u.path && u.path.length) {
      const n = u.path[0];
      const cl = B.cell[n.y * COLS + n.x];
      if (cl && cl.type === 'wall' && cl.team !== u.team) {
        u.hit = cl;
      } else {
        const slow = B.moatAt[Math.floor(u.y) * COLS + Math.floor(u.x)] ? 0.5 : 1;
        u.moving = true;
        if (moveToward(u, n.x + 0.5, n.y + 0.5, st.speed * slow, dt)) u.path.shift();
      }
    } else if (u.path) {
      const a = aim === u.home ? aim : aimPoint(aim);
      u.moving = true;
      moveToward(u, a.x, a.y, st.speed, dt);
    }
  }
  if (u.type === 'chief') {
    u.healT -= dt;
    if (u.healT <= 0) {
      const hurtAllies = B.units.filter(a => a.team === u.team && a.st !== 'ko' && a.hp < a.max && hyp(a.x - u.x, a.y - u.y) < 3);
      if (hurtAllies.length) {
        for (const a of hurtAllies) {
          a.hp = Math.min(a.max, a.hp + 30 * u.m);
          addFx({ k: 'img', img: 'heal-plus', x: a.x, y: a.y - 0.6, dur: 0.8, size: 0.7, rise: 0.6 });
        }
        u.healT = 4;
      }
    }
  }
  u.fr = u.strike > 0 ? 4 : u.inReach && u.cd < 0.3 ? 3 : u.moving ? 1 + (Math.floor(u.anim * 6) % 2) : 0;
}

function updateTurret(b, dt) {
  if (!b.alive) return;
  b.cd -= dt;
  if (b.cd > 0) return;
  const spec = TURRET[b.type];
  const s = bsize(b.type);
  const c = { x: b.x + s / 2, y: b.y + s / 2 };
  let best = null;
  let bd = Infinity;
  for (const u of B.units) {
    if (u.team === b.team || u.st === 'ko') continue;
    const d = hyp(u.x - c.x, u.y - c.y);
    if (d <= spec.range[b.lvl - 1] && d >= spec.min && d < bd) { bd = d; best = u; }
  }
  if (!best) return;
  b.cd = spec.cd;
  const dmg = spec.dmg[b.lvl - 1];
  if (b.type === 'tower') {
    fireProjectile('spear', { x: c.x, y: c.y - 1 }, best, dmg, b.team, 10);
  } else {
    B.proj.push({ kind: 'boulder', x: c.x, y: c.y, sx: c.x, sy: c.y, tgt: null, tx: best.x, ty: best.y, dmg, team: b.team, speed: 5, t: 0, dur: Math.max(0.5, bd / 5) });
  }
}

function updateProjectiles(dt) {
  for (const p of B.proj) {
    p.t += dt;
    if (p.kind === 'boulder') {
      const k = Math.min(1, p.t / p.dur);
      p.x = p.sx + (p.tx - p.sx) * k;
      p.y = p.sy + (p.ty - p.sy) * k;
      p.h = Math.sin(k * Math.PI) * 1.8;
      if (k >= 1) {
        p.done = true;
        for (const u of B.units) if (u.team !== p.team && u.st !== 'ko' && hyp(u.x - p.tx, u.y - p.ty) <= 1) hurt(u, p.dmg);
        addFx({ k: 'img', img: 'stone-chips', x: p.tx, y: p.ty, dur: 0.6, size: 1.6 });
        sfx('thud');
      }
    } else {
      if (validTgt(p.tgt)) {
        const a = aimPoint(p.tgt);
        p.tx = a.x;
        p.ty = a.y;
      }
      p.ang = Math.atan2(p.ty - p.y, p.tx - p.x);
      if (moveToward(p, p.tx, p.ty, p.speed, dt)) {
        p.done = true;
        if (validTgt(p.tgt)) {
          hurt(p.tgt, p.dmg);
          addFx({ k: 'img', img: 'hit-spark', x: p.tx, y: p.ty, dur: 0.25, size: 0.7 });
          sfx('hit');
        }
      }
    }
  }
  B.proj = B.proj.filter(p => !p.done);
}

function updateTraps(dt) {
  for (const b of B.blds) {
    if (!b.alive) continue;
    if (b.type === 'moat' && !b.ready) {
      b.cd -= dt;
      if (b.cd <= 0) b.ready = true;
    }
    if (b.type !== 'spikes' && b.type !== 'moat') continue;
    if (b.type === 'spikes' && !b.armed) continue;
    if (b.type === 'moat' && !b.ready) continue;
    const victim = B.units.find(u => u.team !== b.team && u.st !== 'ko' && Math.floor(u.x) === b.x && Math.floor(u.y) === b.y);
    if (!victim) continue;
    if (b.type === 'spikes') {
      b.armed = false;
      hurt(victim, SPIKE_DMG);
    } else {
      b.ready = false;
      b.cd = SHARK_RECHARGE;
      hurt(victim, SHARK_DMG);
      addFx({ k: 'img', img: 'shark-bite', x: b.x + 0.5, y: b.y + 0.4, dur: 0.7, size: 1.4 });
    }
    sfx('hit');
  }
}

function separate() {
  const live = B.units.filter(u => u.st !== 'ko');
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i];
      const b = live[j];
      const d = hyp(a.x - b.x, a.y - b.y);
      if (d > 0.01 && d < 0.4) {
        const push = (0.4 - d) * 0.25;
        const nx = (a.x - b.x) / d;
        const ny = (a.y - b.y) / d;
        a.x += nx * push;
        a.y += ny * push;
        b.x -= nx * push;
        b.y -= ny * push;
      }
    }
  }
}

function endBattle(reason) {
  B.over = reason;
  B.overT = 0;
}

function stepBattle(dt) {
  B.t += dt;
  for (const p of B.pend) {
    p.t += dt;
    if (p.t >= 0.55 && !p.done) {
      p.done = true;
      const u = p.dark ? newUnit(p.type, 'd', p.x, p.y, 'attack', p.m) : newUnit(p.type, 'o', p.x, p.y, 'attack', B.mult);
      u.fromBar = !p.dark;
      addFx({ k: 'img', img: 'dust-puff', x: p.x, y: p.y + 0.2, dur: 0.5, size: 1 });
    }
  }
  B.pend = B.pend.filter(p => !p.done);
  for (const u of B.units) updateUnit(u, dt);
  separate();
  for (const u of B.units) {
    u.x = clamp(u.x, 0.3, COLS - 0.3);
    u.y = clamp(u.y, 0.3, ROWS - 0.3);
  }
  for (const b of B.blds) {
    b.flash = Math.max(0, b.flash - dt);
    if (b.type === 'tower' || b.type === 'thrower') updateTurret(b, dt);
  }
  updateTraps(dt);
  updateProjectiles(dt);
  B.fx = B.fx.filter(f => (f.t += dt) < f.dur);
  B.units = B.units.filter(u => u.st !== 'ko' || u.koT < 2.1);
  if (B.over) {
    B.overT += dt;
    return;
  }
  const mine = B.units.some(u => u.team === 'o' && u.st !== 'ko');
  const dark = B.units.some(u => u.team === 'd' && u.st !== 'ko');
  const dp = B.pend.some(p => p.dark);
  if (B.kind === 'raid') {
    const waiting = B.pend.length > 0 || Object.values(B.avail).some(n => n > 0);
    if (B.destroyed >= B.total) endBattle('clear');
    else if (B.t >= BATTLE_TIME) endBattle('time');
    else if (B.retreat) endBattle('retreat');
    else if (!mine && !waiting) endBattle('out');
  } else if (B.faleDown || B.t >= DEFENCE_TIME) {
    endBattle('lose');
  } else if (!dark && !dp) {
    endBattle('win');
  }
}

function battleStars() {
  const pct = B.total ? B.destroyed / B.total : 0;
  return (pct >= 0.5 ? 1 : 0) + (B.faleDown ? 1 : 0) + (B.destroyed >= B.total ? 1 : 0);
}

function finishBattle() {
  if (B.chiefKo) S.chiefRest = now() + CHIEF_REST * 1000;
  if (B.kind === 'raid') {
    for (const t of ['warrior', 'archer', 'smasher']) {
      S.army[t] = B.avail[t] + B.units.filter(u => u.fromBar && u.type === t && u.st !== 'ko').length;
    }
    const stars = battleStars();
    const tribe = TRIBES[B.tribeId];
    const prev = S.stars[B.tribeId] || 0;
    const win = stars >= 1;
    const share = win ? (B.destroyed / B.total) * (prev ? 0.3 : 1) : 0;
    const gain = { wood: 0, stone: 0, food: 0 };
    ['wood', 'stone', 'food'].forEach((k, i) => {
      const before = S.res[k];
      addRes(k, Math.round(tribe.loot[i] * share));
      gain[k] = Math.round(S.res[k] - before);
    });
    S.stars[B.tribeId] = Math.max(prev, stars);
    S.raids++;
    if (S.raids % 2 === 0) S.pendingDefence = true;
    const ending = B.tribeId === 'tepanui' && win && !S.endSeen;
    if (ending) S.endSeen = true;
    result = { kind: 'raid', win, stars, gain, tribe: tribe.name, pct: Math.round((B.destroyed / B.total) * 100), ending };
  } else {
    const win = B.over === 'win';
    const gain = { wood: 0, stone: 0, food: 0 };
    if (win) {
      const food = 40 + 20 * faleLvl();
      const before = S.res.food;
      addRes('food', food);
      gain.food = Math.round(S.res.food - before);
    } else {
      const frac = 0.1 + 0.4 * (B.destroyed / B.total);
      for (const k of ['wood', 'stone', 'food']) {
        gain[k] = -Math.round(S.res[k] * frac);
        S.res[k] += gain[k];
      }
    }
    result = { kind: 'defend', win, gain };
  }
  B = null;
  syncUnits();
  save();
  showResult();
}

function triggerAlert() {
  V.alert = { t: 0, beat: -1 };
  $('alert').classList.add('on');
  if (mode !== 'village') show('village');
}

function startDefence() {
  V.alert = null;
  $('alert').classList.remove('on');
  createDefence();
  show('battle');
}

function startRaid(id) {
  if (!campB() || (totalArmy() === 0 && S.chiefRest > now())) {
    toast('Train some units at your camp first.');
    return;
  }
  createRaid(id);
  $('rpanel').classList.remove('on');
  show('voyage');
  const canoe = $('vcanoe');
  canoe.style.transition = 'none';
  canoe.style.transform = 'translateX(-60vw)';
  void canoe.offsetWidth;
  canoe.style.transition = 'transform 2s ease-in-out';
  canoe.style.transform = 'translateX(110vw)';
  setTimeout(() => {
    if (mode === 'voyage') show('battle');
  }, 2200);
}

function initAudio() {
  if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
  if (audio.state === 'suspended') audio.resume();
}

function tone(freq, dur, type, vol, slide, delay) {
  const t = audio.currentTime + (delay || 0);
  const o = audio.createOscillator();
  const g = audio.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.linearRampToValueAtTime(Math.max(20, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(audio.destination);
  o.start(t);
  o.stop(t + dur);
}

function noise(dur, vol, freq) {
  const len = Math.floor(audio.sampleRate * dur);
  const buf = audio.createBuffer(1, len, audio.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const s = audio.createBufferSource();
  const f = audio.createBiquadFilter();
  const g = audio.createGain();
  s.buffer = buf;
  f.type = 'bandpass';
  f.frequency.value = freq;
  g.gain.setValueAtTime(vol, audio.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
  s.connect(f).connect(g).connect(audio.destination);
  s.start();
}

const SFX = {
  drum: () => { tone(120, 0.35, 'sine', 0.6, -70); tone(80, 0.4, 'sine', 0.5, -40, 0.15); },
  chop: () => noise(0.08, 0.3, 1800),
  hit: () => { noise(0.06, 0.25, 900); tone(150, 0.08, 'square', 0.08, -80); },
  thud: () => { tone(90, 0.3, 'sine', 0.5, -60); noise(0.12, 0.2, 300); },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, 'triangle', 0.25, 0, i * 0.14)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.35, 'sawtooth', 0.12, 0, i * 0.2))
};
const lastSfx = {};

function sfx(name) {
  if (!S.sound || !audio) return;
  const t = performance.now();
  if (t - (lastSfx[name] || 0) < 70) return;
  lastSfx[name] = t;
  SFX[name]();
}

function imgDraw(name, x, y, w, h) {
  ctx.drawImage(IMG[name], x, y, w, h);
}

function bar(x, y, w, frac, color) {
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.fillRect(x - 0.03, y - 0.03, w + 0.06, 0.16);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * clamp(frac, 0, 1), 0.1);
}

const hpColor = f => (f > 0.5 ? '#5fd35f' : f > 0.25 ? '#f2c230' : '#e8493b');

function groundFor(row, sc) {
  return row < GRASS_ROWS ? sc.ground : row < 14 ? 'ground-sand' : 'ground-beach-edge';
}

function drawUnit(u) {
  const size = u.type === 'chief' ? 1.55 : 1.4;
  ctx.save();
  ctx.translate(u.x, u.y + FEET);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 0.32, 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = u.alpha === undefined ? 1 : u.alpha;
  if (u.face < 0) ctx.scale(-1, 1);
  ctx.drawImage(IMG[u.img], u.fr * 120, 0, 120, 120, -size / 2, -size * 0.96, size, size);
  ctx.restore();
}

function drawBuilding(b, sc, t) {
  const s = bsize(b.type);
  const sz = s * 1.18;
  const building = b.until > 0 && b.until > now();
  ctx.save();
  if (building) ctx.globalAlpha = 0.55;
  if (b.flash > 0) ctx.globalAlpha = 0.7;
  imgDraw(`${b.type}-${Math.max(1, b.lvl)}`, b.x + s / 2 - sz / 2, b.y + s + 0.12 - sz, sz, sz);
  ctx.restore();
  if (b.type === 'fale') {
    ctx.save();
    ctx.translate(b.x + 1.75, b.y + 0.95);
    ctx.rotate(Math.sin(t * 3) * 0.04);
    imgDraw(b.team === 'd' ? 'fale-flag-dark' : 'fale-flag-orange', -0.35, -1.3, 0.7, 1.4);
    ctx.restore();
  }
}

function drawGhost(p) {
  const s = bsize(p.type);
  ctx.save();
  ctx.globalAlpha = 0.6;
  if (s === 2) imgDraw(`${p.type}-1`, p.x + 1 - 1.18, p.y + 2.12 - 2.36, 2.36, 2.36);
  else imgDraw(GHOST_IMG[p.type], p.x - 0.1, p.y - 0.1, 1.2, 1.2);
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = p.ok ? '#3bd33b' : '#e8392b';
  ctx.fillRect(p.x, p.y, s, s);
  ctx.restore();
}

function drawFx(f) {
  const k = f.t / f.dur;
  ctx.save();
  ctx.globalAlpha = 1 - k * k;
  if (f.k === 'text') {
    ctx.font = 'bold 0.42px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 0.1;
    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.fillStyle = f.color;
    ctx.strokeText(f.text, f.x, f.y - k * 0.8);
    ctx.fillText(f.text, f.x, f.y - k * 0.8);
  } else {
    const sz = f.size * (0.7 + 0.5 * k);
    imgDraw(f.img, f.x - sz / 2, f.y - sz / 2 - k * (f.rise || 0), sz, sz);
  }
  ctx.restore();
}

function drawProjectile(p) {
  ctx.save();
  if (p.kind === 'boulder') {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 0.25, 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
    imgDraw('boulder', p.x - 0.35, p.y - p.h - 0.35, 0.7, 0.7);
  } else {
    ctx.translate(p.x, p.y);
    ctx.rotate(p.ang);
    const w = p.kind === 'spear' ? 1 : 0.8;
    imgDraw(p.kind, -w / 2, -w / 2, w, w);
  }
  ctx.restore();
}

function drawScene(sc, t) {
  const { W, H, T, ox, oy, dpr } = view;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.translate(ox, oy);
  ctx.scale(T, T);
  const i0 = -Math.ceil(ox / T) - 1;
  const i1 = COLS + Math.ceil((W - ox - COLS * T) / T) + 1;
  const j0 = -Math.ceil(oy / T) - 1;
  const j1 = ROWS + Math.ceil((H - oy - ROWS * T) / T) + 1;
  for (let j = j0; j <= j1; j++) {
    const name = j >= ROWS ? 'ground-sea' : groundFor(Math.max(0, j), sc);
    for (let i = i0; i <= i1; i++) imgDraw(name, i, j, 1.02, 1.02);
  }
  const items = [];
  const add = (y, fn) => items.push({ y, fn });
  const walls = new Set(sc.blds.filter(b => b.type === 'wall' && b.alive !== false).map(b => b.x + ',' + b.y));
  const style = sc.style;
  for (const b of sc.blds) {
    const dead = b.alive === false;
    if (b.type === 'moat') {
      imgDraw(b.ready === false ? 'moat-empty' : 'moat', b.x, b.y, 1.02, 1.02);
    } else if (b.type === 'spikes') {
      if (b.team !== 'd' || b.armed === false) imgDraw(b.armed === false ? 'spikes-sprung' : 'spikes', b.x - 0.1, b.y - 0.1, 1.2, 1.2);
    } else if (b.type === 'wall') {
      if (dead) {
        add(b.y + 1, () => imgDraw('rubble', b.x - 0.1, b.y - 0.1, 1.2, 1.2));
        continue;
      }
      const lvl = Math.max(1, b.lvl);
      if (walls.has(b.x + 1 + ',' + b.y)) add(b.y + 0.99, () => imgDraw(`${style}-${lvl}-straight`, b.x + 0.42, b.y - 0.28, 1.16, 1.16));
      add(b.y + 1, () => {
        ctx.save();
        if (b.until > now() || b.flash > 0) ctx.globalAlpha = 0.6;
        imgDraw(`${style}-${lvl}-post`, b.x - 0.08, b.y - 0.28, 1.16, 1.16);
        ctx.restore();
      });
    } else if (b.type === 'torch') {
      add(b.y + 1, () => {
        const f = 1 + Math.sin(t * 11 + b.x) * 0.06;
        ctx.save();
        ctx.globalAlpha = 0.85 + Math.sin(t * 13 + b.y) * 0.15;
        imgDraw('fire-torch', b.x + 0.5 - 0.55 * f, b.y + 1 - 1.1 * f, 1.1 * f, 1.1 * f);
        ctx.restore();
      });
    } else if (dead) {
      const s = bsize(b.type);
      add(b.y + s, () => imgDraw('rubble', b.x + s / 2 - 1.1, b.y + s - 1.9, 2.2, 2.2));
    } else {
      add(b.y + bsize(b.type), () => drawBuilding(b, sc, t));
    }
  }
  for (const p of sc.props) {
    add(p.y + 1, () => {
      const cut = p.until > now();
      if (p.k === 'palm') imgDraw(cut ? 'palm-chopped' : 'palm', p.x + 0.5 - 0.85, p.y + 1.02 - 1.7, 1.7, 1.7);
      else imgDraw(cut ? 'rock-small' : 'rock-big', p.x - 0.05, p.y - 0.05, 1.1, 1.1);
    });
  }
  if (sc.drum) {
    const bounce = sc.alert ? Math.abs(Math.sin(t * 7)) * 0.18 : 0;
    add(sc.drum.y + 1, () => imgDraw('drum', sc.drum.x - 0.05, sc.drum.y - 0.1 - bounce, 1.1, 1.1));
  }
  for (const u of sc.units) add(u.y + FEET, () => drawUnit(u));
  items.sort((a, b) => a.y - b.y);
  for (const it of items) it.fn();
  for (const b of sc.blds) {
    if (b.alive === false || UNTARGETED.includes(b.type) && b.type !== 'wall') continue;
    const s = bsize(b.type);
    if (b.until > now()) {
      bar(b.x + s * 0.1, b.y + s - 0.05, s * 0.8, 1 - (b.until - now()) / b.dur, '#4aa8ff');
    } else if (b.max !== undefined && (b.hp < b.max || (sc.kind && b.type !== 'wall'))) {
      bar(b.x + s * 0.15, b.type === 'wall' ? b.y - 0.1 : b.y - 0.2, s * 0.7, b.hp / b.max, hpColor(b.hp / b.max));
    }
  }
  for (const u of sc.units) if (u.hp !== undefined && u.hp < u.max && u.st !== 'ko') bar(u.x - 0.3, u.y - 1.05 + FEET, 0.6, u.hp / u.max, hpColor(u.hp / u.max));
  for (const p of sc.proj) drawProjectile(p);
  for (const f of sc.fx) drawFx(f);
}

function drawBattleOverlays(t) {
  for (const p of B.pend) {
    if (p.t < 0) continue;
    const k = Math.min(1, p.t / 0.55);
    if (!p.dark) {
      ctx.save();
      ctx.globalAlpha = 0.9;
      const sz = 0.8 + Math.sin(t * 8) * 0.06;
      imgDraw('target', p.x - sz / 2, p.y - sz / 2, sz, sz);
      ctx.restore();
    }
    imgDraw('canoe', p.x - 1, p.y + 0.9 + (1 - k) * 3.5 - 1, 2, 1);
  }
}

function draw(t) {
  if (mode === 'village') {
    const sc = { blds: S.blds, props: S.props, units: V.workers.concat(V.army), proj: [], fx: V.fx, ground: REGIONS[0].ground, style: 'wall', drum: V.drum, alert: V.alert };
    drawScene(sc, t);
    if (V.place && V.place.x > -5) drawGhost(V.place);
  } else {
    drawScene(B, t);
    drawBattleOverlays(t);
  }
}

function toast(text) {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), 2200);
}

const icon = (name, cls) => `<img class="${cls || 'ic'}" src="${src(name)}" alt="">`;
const costHtml = (w, s) => (w ? icon('icon-wood') + w + ' ' : '') + (s ? icon('icon-stone') + s : '');

function hudHtml() {
  const cap = capOf();
  const chip = (img, k) => `<div class="chip">${icon(img)}<span>${Math.floor(S.res[k])}<small>/${cap}</small></span></div>`;
  return chip('icon-wood', 'wood') + chip('icon-stone', 'stone') + chip('kumara-basket', 'food') +
    `<button class="mini" data-act="snd">${S.sound ? 'Sound on' : 'Sound off'}</button>`;
}

function battleHudHtml() {
  const timeLeft = Math.max(0, Math.ceil((B.kind === 'raid' ? BATTLE_TIME : DEFENCE_TIME) - B.t));
  const clock = `<div class="chip">${Math.floor(timeLeft / 60)}:${String(timeLeft % 60).padStart(2, '0')}</div>`;
  if (B.kind === 'defend') {
    const left = B.units.filter(u => u.team === 'd' && u.st !== 'ko').length + B.pend.filter(p => p.dark).length;
    return `<div class="chip">${icon('icon-defend')}Raiders left: ${left}</div>${clock}`;
  }
  const stars = battleStars();
  const pct = Math.round((B.destroyed / B.total) * 100);
  return `<div class="stars">${[0, 1, 2].map(i => icon(i < stars ? 'icon-star' : 'icon-star-empty')).join('')}</div>${clock}<div class="chip">${pct}%</div>`;
}

function battleBarHtml() {
  const types = ['warrior', 'archer', 'smasher', 'chief'];
  const buttons = types.filter(t => B.avail[t] > 0 || B.sel === t).map(t =>
    `<button class="unit ${B.sel === t ? 'sel' : ''}" data-act="pick" data-v="${t}">${icon('icon-' + t)}<b>${B.avail[t]}</b></button>`).join('');
  return `${buttons}<button class="btn small" data-act="retreat">Retreat</button>`;
}

function showHint() {
  const el = $('hint');
  const camp = S.blds.some(b => b.type === 'camp');
  const hints = [
    { k: 'camp', when: !camp, text: 'Build a Training Camp so you can raise an army. Tap Build.' },
    { k: 'train', when: campB() && totalArmy() === 0 && !starsTotal(), text: 'Tap your camp and train some warriors.' },
    { k: 'map', when: totalArmy() >= 3 && !starsTotal(), text: 'Open the map and raid the Manono Fishers!' },
    { k: 'tower', when: starsTotal() > 0 && !countOf('tower'), text: 'Nice one! Build a tower to defend your village.' }
  ];
  const h = hints.find(x => x.when && !S.tut[x.k]);
  const on = mode === 'village' && h && !V.place && !V.sheet && !V.alert;
  el.classList.toggle('on', Boolean(on));
  if (on && el.dataset.k !== h.k) {
    el.dataset.k = h.k;
    el.innerHTML = `${icon('icon-chief', 'chief')}<span>${h.text}</span><button data-act="hintx" data-v="${h.k}">x</button>`;
  }
}

function sheetHtml() {
  const v = V.sheet;
  if (!v) return '';
  if (v.kind === 'build') {
    const rows = BUILD_ORDER.map(type => {
      const d = BUILD[type];
      const [w, s] = d.cost[0];
      const count = countOf(type);
      const limit = limitOf(type);
      let why = '';
      if (limit === 0) why = 'Needs a higher Fale';
      else if (count >= limit) why = 'Limit reached';
      else if (!canAfford(w, s)) why = 'Not enough resources';
      return `<div class="row ${why ? 'off' : ''}" data-act="buildpick" data-v="${type}">${icon(d.icon, 'big')}<div class="grow"><b>${d.name}</b><br><small>${why || d.desc}</small></div><div class="cost">${costHtml(w, s)}<br><small>${count}/${limit}</small></div></div>`;
    }).join('');
    return `<div class="head"><b>Build</b><button class="x" data-act="close">x</button></div><div class="list">${rows}</div>`;
  }
  const b = S.blds.find(x => x.id === v.id);
  const d = BUILD[b.type];
  const up = upgradeState(b);
  let body = `<p>${d.desc}</p>`;
  if (b.until) body += `<p>${b.lvl ? 'Upgrading' : 'Building'}... ${Math.ceil((b.until - now()) / 1000)}s left</p>`;
  if (b.type === 'camp' && b.lvl > 0 && !b.until) {
    const cap = CAMP_CAP[b.lvl - 1];
    body += `<p>Army ${housing()}/${cap}: ${S.army.warrior} warriors, ${S.army.archer} archers, ${S.army.smasher} smashers. Strength ${armyPower()}. Chief ${S.chiefRest > now() ? 'resting' : 'ready'}.</p><div class="train">`;
    for (const t of ['warrior', 'archer', 'smasher']) {
      const u = UNITS[t];
      const locked = b.lvl < u.camp;
      const blocked = locked || S.res.food < u.food || housing() + u.house > cap;
      body += `<button class="unit ${blocked ? 'off' : ''}" data-act="train" data-v="${t}">${icon('icon-' + t)}<span>${u.name}</span><small>${locked ? 'Camp ' + u.camp : icon('kumara-basket') + u.food}</small></button>`;
    }
    body += '</div>';
    if (S.queue.length) {
      const first = UNITS[S.queue[0]];
      const prog = 1 - (S.trainEnd - now()) / (first.time * 1000);
      body += `<div class="queue">${S.queue.map(q => icon('icon-' + q)).join('')}<div class="prog"><i style="width:${clamp(prog, 0, 1) * 100}%"></i></div></div>`;
    }
  }
  const buttons = [];
  if (b.lvl < d.max || b.until) {
    const [w, s] = d.cost[Math.min(b.lvl, d.max - 1)];
    buttons.push(`<button class="btn ${up.ok ? '' : 'off'}" data-act="upgrade" data-v="${b.id}">${icon('icon-upgrade')}Upgrade<br><small>${up.ok ? costHtml(w, s) + ' ' + d.time[b.lvl] + 's' : up.why}</small></button>`);
  }
  if (!b.until) buttons.push(`<button class="btn" data-act="move" data-v="${b.id}">Move</button>`);
  return `<div class="head"><b>${d.name} ${b.lvl ? 'level ' + b.lvl : ''}</b><button class="x" data-act="close">x</button></div><div class="body">${body}<div class="btns">${buttons.join('')}</div></div>`;
}

function setHtml(id, html) {
  const el = $(id);
  if (el.dataset.html !== html) {
    el.dataset.html = html;
    el.innerHTML = html;
  }
}

function refreshUi() {
  if (mode === 'village') {
    setHtml('hud', hudHtml());
    showHint();
    setHtml('barp', V.place ? `<button class="btn" data-act="cancel">Cancel</button>${MULTI_PLACE.includes(V.place.type) && !V.place.moving ? '<button class="btn go" data-act="done">Done</button>' : ''}<span class="tip">${BUILD[V.place.type].name}: drag, then lift to place</span>` : '');
    setHtml('sheet', sheetHtml());
  }
  if (mode === 'battle') {
    setHtml('hudb', battleHudHtml());
    setHtml('barb', B.kind === 'raid' ? battleBarHtml() : '<span class="tip">Your army and defences are fighting back!</span>');
  }
}

function openSheet(sheet) {
  V.sheet = sheet;
  $('sheet').classList.add('on');
  refreshUi();
  show(mode);
}

function closeSheet() {
  V.sheet = null;
  $('sheet').classList.remove('on');
}

function show(m) {
  mode = m;
  for (const id of ['title', 'map', 'voyage', 'result', 'ending']) $(id).classList.toggle('on', id === m);
  const vil = m === 'village';
  $('hud').classList.toggle('on', vil);
  $('bar').classList.toggle('on', vil && !V.place);
  $('barp').classList.toggle('on', vil && Boolean(V.place));
  $('hudb').classList.toggle('on', m === 'battle');
  $('barb').classList.toggle('on', m === 'battle');
  if (m !== 'village') {
    closeSheet();
    $('hint').classList.remove('on');
  }
  $('hint').dataset.k = '';
  refreshUi();
}

function starsHtml(n) {
  return [0, 1, 2].map(i => icon(i < n ? 'icon-star' : 'icon-star-empty', 'star')).join('');
}

const regionOpen = i => i === 0 || (S.stars[REGIONS[i - 1].tribes[2]] || 0) >= 1;

function tribeUnlocked(id) {
  const ri = REGIONS.findIndex(r => r.tribes.includes(id));
  const idx = REGIONS[ri].tribes.indexOf(id);
  return idx > 0 ? (S.stars[REGIONS[ri].tribes[idx - 1]] || 0) >= 1 : regionOpen(ri);
}

function regionPanel(i) {
  const panel = $('rpanel');
  if (i === 'australia') {
    panel.innerHTML = `<button class="x" data-act="rclose">x</button><img class="banner" src="${src('region-australia-locked')}" alt=""><h2>Australia</h2><p>Coming soon.</p>`;
  } else {
    const r = REGIONS[i];
    const cards = r.tribes.map(id => {
      const t = TRIBES[id];
      const open = tribeUnlocked(id);
      return `<div class="card ${open ? '' : 'off'}"><img class="portrait" src="${src(t.img)}" alt=""><div class="info"><b>${t.name}</b><div>${starsHtml(S.stars[id] || 0)}</div><small>Recommended strength ${t.rec} (yours ${armyPower()})</small></div>${open ? `<button class="btn go" data-act="raid" data-v="${id}">${icon('icon-raid')}Raid</button>` : icon('icon-lock', 'lock')}</div>`;
    }).join('');
    panel.innerHTML = `<button class="x" data-act="rclose">x</button><img class="banner" src="${src(r.banner)}" alt=""><h2>${r.name}</h2>${cards}`;
  }
  panel.classList.add('on');
}

function buildMap() {
  const html = REGIONS.map((r, i) => {
    const open = regionOpen(i);
    return `<button class="spot ${open ? '' : 'off'}" style="left:${r.pos[0]}%;top:${r.pos[1]}%" data-act="region" data-v="${i}">${open ? '' : icon('icon-lock')}${r.name}</button>`;
  }).join('');
  $('spots').innerHTML = html + `<button class="spot off" style="left:17%;top:31%" data-act="region" data-v="australia">${icon('icon-lock')}Australia</button>`;
}

function showResult() {
  const r = result;
  $('rart').src = src(r.win ? 'win' : 'lose');
  const gain = ['wood', 'stone', 'food'].filter(k => r.gain[k]).map(k => `<div>${icon(k === 'food' ? 'kumara-basket' : 'icon-' + k)}${r.gain[k] > 0 ? '+' : ''}${r.gain[k]}</div>`).join('');
  if (r.kind === 'raid') {
    $('rbody').innerHTML = `<h1>${r.win ? 'Victory!' : 'Raid failed'}</h1><p>${r.tribe}: ${r.pct}% destroyed</p><div class="stars big">${starsHtml(r.stars)}</div><div class="loot">${gain || '<div>No loot this time</div>'}</div>`;
  } else {
    $('rbody').innerHTML = `<h1>${r.win ? 'Village defended!' : 'Raiders got away!'}</h1><p>${r.win ? 'The raiders have been sent packing.' : 'They grabbed some of your stores.'}</p><div class="loot">${gain}</div>`;
  }
  $('rback').textContent = r.ending ? 'Continue' : 'Back to village';
  sfx(r.win ? 'win' : 'lose');
  show('result');
}

function toVillage() {
  show('village');
  V.defTimer = 0;
  if (S.pendingDefence) {
    S.pendingDefence = false;
    triggerAlert();
  }
}

function startGame(fresh) {
  if (fresh) {
    const sound = S.sound;
    S = freshSave();
    S.sound = sound;
  }
  V = { workers: [], army: [], fx: [], drum: null, place: null, sheet: null, defTimer: 0, alert: null, claimed: new Set() };
  catchUp((now() - S.at) / 1000);
  layoutChanged();
  syncUnits();
  save();
  toVillage();
}

function act(name, v) {
  if (name === 'play') startGame(!hasSave);
  else if (name === 'newgame') {
    $('confirm').classList.add('on');
  } else if (name === 'yes') {
    $('confirm').classList.remove('on');
    startGame(true);
  } else if (name === 'no') $('confirm').classList.remove('on');
  else if (name === 'snd') {
    S.sound = !S.sound;
    $('sndt').textContent = S.sound ? 'Sound on' : 'Sound off';
    if (V || hasSave) save();
  } else if (name === 'build') openSheet({ kind: 'build' });
  else if (name === 'army') {
    const c = campB();
    if (c) openSheet({ kind: 'info', id: c.id });
    else toast('Build a Training Camp first.');
  } else if (name === 'close') {
    closeSheet();
    refreshUi();
  } else if (name === 'buildpick') {
    const d = BUILD[v];
    const [w, s] = d.cost[0];
    if (limitOf(v) > 0 && countOf(v) < limitOf(v) && canAfford(w, s)) startPlacing(v);
  } else if (name === 'upgrade') {
    const b = S.blds.find(x => x.id === Number(v));
    if (upgradeState(b).ok) startUpgrade(b);
  } else if (name === 'move') {
    const b = S.blds.find(x => x.id === Number(v));
    startPlacing(b.type, b);
  }
  else if (name === 'train') train(v);
  else if (name === 'cancel' || name === 'done') {
    V.place = null;
    show('village');
  } else if (name === 'hintx') {
    S.tut[v] = true;
    save();
  } else if (name === 'map') {
    buildMap();
    $('rpanel').classList.remove('on');
    show('map');
  } else if (name === 'mapback') show('village');
  else if (name === 'region') {
    if (v === 'australia') regionPanel(v);
    else if (regionOpen(Number(v))) regionPanel(Number(v));
    else toast('Beat the last tribe in ' + REGIONS[Number(v) - 1].name + ' first.');
  } else if (name === 'rclose') $('rpanel').classList.remove('on');
  else if (name === 'raid') startRaid(v);
  else if (name === 'pick') B.sel = v;
  else if (name === 'retreat') B.retreat = true;
  else if (name === 'alertgo') startDefence();
  else if (name === 'back') {
    if (result.ending) show('ending');
    else toVillage();
  } else if (name === 'endback') toVillage();
}

function tileAt(e) {
  const r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left - view.ox) / view.T, y: (e.clientY - r.top - view.oy) / view.T };
}

function updateGhost(p, e) {
  const t = tileAt(e);
  const s = bsize(p.type);
  p.x = s === 2 ? Math.round(t.x - 1) : Math.floor(t.x);
  p.y = s === 2 ? Math.round(t.y - 1) : Math.floor(t.y);
  p.ok = canPlace(p.type, p.x, p.y, p.moving) && (p.moving || canAfford(...placeCost(p.type)));
}

function onDown(e) {
  initAudio();
  const t = tileAt(e);
  if (mode === 'village' && V.place) {
    V.place.down = true;
    updateGhost(V.place, e);
  } else if (mode === 'village') {
    const b = S.blds.find(x => t.x >= x.x && t.x < x.x + bsize(x.type) && t.y >= x.y && t.y < x.y + bsize(x.type));
    if (b) openSheet({ kind: 'info', id: b.id });
    else closeSheet();
  } else if (mode === 'battle' && B.kind === 'raid') {
    B.down = true;
    deployAt(t);
  }
}

function deployAt(t) {
  const tx = Math.floor(t.x);
  const ty = Math.floor(t.y);
  if (!B.over && B.sel && B.avail[B.sel] > 0 && tx >= 0 && tx < COLS && ty >= GRASS_ROWS && ty < ROWS && (tx !== B.lastTx || ty !== B.lastTy)) {
    B.lastTx = tx;
    B.lastTy = ty;
    deploy(B.sel, tx, ty);
  }
}

function onMove(e) {
  if (mode === 'village' && V.place) {
    if (V.place.down || e.pointerType === 'mouse') updateGhost(V.place, e);
  } else if (mode === 'battle' && B.down) deployAt(tileAt(e));
}

function onUp(e) {
  if (mode === 'village' && V.place && V.place.down) {
    V.place.down = false;
    updateGhost(V.place, e);
    tryPlace();
  }
  if (B) {
    B.down = false;
    B.lastTx = -1;
  }
}

function loadImages() {
  let loaded = 0;
  const total = IMAGE_NAMES.length;
  return Promise.all(IMAGE_NAMES.map(name => new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      loaded++;
      $('loadbar').style.width = (loaded / total) * 100 + '%';
      resolve();
    };
    img.onerror = () => reject(new Error('Failed to load ' + name));
    img.src = src(name);
    IMG[name] = img;
  })));
}

let last = 0;

function frame(ts) {
  const dt = Math.min(0.05, (ts - last) / 1000 || 0);
  last = ts;
  if (V && (mode === 'village' || mode === 'map')) tickVillage(dt);
  if (B && mode === 'battle') {
    stepBattle(dt);
    if (B.over && B.overT >= 1.2) finishBattle();
  }
  if (V && (mode === 'village' || mode === 'battle')) draw(ts / 1000);
  if (mode === 'village' || mode === 'battle') refreshUi();
  requestAnimationFrame(frame);
}

async function init() {
  const data = loadSave();
  hasSave = data !== null;
  S = data || freshSave();
  V = null;
  $('sndt').textContent = S.sound ? 'Sound on' : 'Sound off';
  $('play').textContent = hasSave ? 'Continue' : 'Play';
  $('newgame').style.display = hasSave ? '' : 'none';
  ensureGraphics();
  window.addEventListener('resize', ensureGraphics);
  document.addEventListener('pointerup', e => {
    const el = e.target.closest('[data-act]');
    if (!el || el.classList.contains('off')) return;
    initAudio();
    act(el.dataset.act, el.dataset.v);
  });
  cv.addEventListener('pointerdown', onDown);
  cv.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  document.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      hiddenAt = now();
      if (V) save();
    } else if (V) {
      catchUp((now() - hiddenAt) / 1000);
    }
  });
  setInterval(() => {
    if (V && mode !== 'title') save();
  }, 10000);
  await loadImages();
  $('loading').style.display = 'none';
  $('menu').style.display = '';
  requestAnimationFrame(frame);
}

init();
