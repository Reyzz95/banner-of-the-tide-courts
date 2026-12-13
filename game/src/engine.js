// Battle engine: initiative queue, terrain-aware movement, combat forecasts,
// signature abilities, status effects and the enemy (and auto-play) AI.
// Pure logic — no DOM — so it can be playtested headlessly in Node.

import { CLASSES, COLS, HEROES, MISSIONS, ROWS, TERRAIN } from './data.js';

export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const key = (x, y) => x + ',' + y;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;

let nextId = 1;
function makeUnit(cls, name, side, x, y, level) {
  const c = CLASSES[cls];
  const bonus = side === 'hero' ? Math.max(0, level - 1) : 0;
  return {
    id: nextId++, cls, name, side, x, y, level,
    maxHp: c.hp + bonus * 4, hp: c.hp + bonus * 4,
    atk: c.atk + bonus, def: c.def, mov: c.mov, spd: c.spd,
    range: c.range.slice(), cooldown: 0, shield: 0,
    status: {}, alive: true, moved: false, acted: false, enraged: false,
    kills: 0, damageDealt: 0, healingDone: 0,
  };
}

export function createBattle(missionIndex, level, seed) {
  const mission = MISSIONS[missionIndex];
  const units = [];
  mission.heroes.forEach(([x, y], i) => {
    units.push(makeUnit(HEROES[i].cls, HEROES[i].name, 'hero', x, y, level));
  });
  for (const f of mission.foes) units.push(makeUnit(f.cls, f.name, 'foe', f.x, f.y, 1));
  const state = {
    missionIndex, mission, level, units,
    rng: makeRng(seed), seed,
    round: 1, queue: [], activeId: null,
    log: [], over: null, turnsTaken: 0,
  };
  startRound(state);
  log(state, mission.title + ' — ' + mission.objective);
  return state;
}

export function log(state, text) {
  state.log.push(text);
  if (state.log.length > 40) state.log.shift();
}

export const unitById = (state, id) => state.units.find((u) => u.id === id);
export const activeUnit = (state) => unitById(state, state.activeId);
export const living = (state, side) => state.units.filter((u) => u.alive && (!side || u.side === side));
export const tileAt = (state, x, y) => state.mission.map[y][x];
export const terrainAt = (state, x, y) => TERRAIN[tileAt(state, x, y)];
export function unitAt(state, x, y) {
  return state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

export function effectiveSpeed(unit) {
  let spd = unit.spd + (unit.enraged ? 2 : 0);
  if (unit.status.slow) spd -= 3;
  return spd;
}
export function effectiveMove(unit) {
  return Math.max(1, unit.mov - (unit.status.slow ? 2 : 0));
}
export function effectiveAtk(unit) {
  let atk = unit.atk + (unit.enraged ? 4 : 0);
  if (unit.status.bless) atk += 3;
  if (unit.status.hexed) atk -= 3;
  return Math.max(1, atk);
}
// Standing on a hill stretches a ranged weapon by one tile.
export function effectiveRange(state, unit, from) {
  const pos = from || unit;
  const [lo, hi] = unit.range;
  const hill = inBounds(pos.x, pos.y) && tileAt(state, pos.x, pos.y) === 'H' && hi > 1;
  return [lo, hi + (hill ? 1 : 0)];
}

// Initiative: fastest first, heroes win ties, then the queue is spent unit by unit.
export function startRound(state) {
  for (const u of living(state)) {
    u.moved = false; u.acted = false;
    if (u.cooldown > 0) u.cooldown -= 1;
    if (tileAt(state, u.x, u.y) === '+' && u.hp < u.maxHp) {
      u.hp = Math.min(u.maxHp, u.hp + 4);
    }
  }
  // Court Mender mercy aura.
  for (const m of living(state).filter((u) => u.cls === 'mender')) {
    for (const ally of living(state, m.side)) {
      if (ally !== m && dist(m, ally) === 1 && ally.hp < ally.maxHp) {
        ally.hp = Math.min(ally.maxHp, ally.hp + 3);
      }
    }
  }
  state.queue = living(state)
    .sort((a, b) => effectiveSpeed(b) - effectiveSpeed(a)
      || (a.side === b.side ? a.id - b.id : a.side === 'hero' ? -1 : 1))
    .map((u) => u.id);
  advance(state);
}

// Move to the next living unit in the queue, applying start-of-turn effects.
// Returns event objects the renderer can animate.
export function advance(state) {
  const events = [];
  while (true) {
    if (checkEnd(state)) { state.activeId = null; return events; }
    if (state.queue.length === 0) {
      state.round += 1;
      log(state, '— Round ' + state.round + ' —');
      startRound(state);
      return events;
    }
    const id = state.queue.shift();
    const unit = unitById(state, id);
    if (!unit || !unit.alive) continue;
    state.activeId = id;
    unit.moved = false; unit.acted = false;
    // Damage over time ticks before the unit may act.
    for (const kind of ['burn', 'poison']) {
      if (unit.status[kind] && unit.alive) {
        const dealt = dealDamage(state, unit, 3, null, true);
        events.push({ type: 'dot', unit: unit.id, kind, amount: dealt });
        log(state, unit.name + ' suffers ' + dealt + ' ' + kind + ' damage.');
        tickStatus(unit, kind);
      }
    }
    if (!unit.alive) { events.push({ type: 'death', unit: unit.id }); continue; }
    if (unit.status.stun) {
      tickStatus(unit, 'stun');
      log(state, unit.name + ' is stunned and loses the turn.');
      events.push({ type: 'stunned', unit: unit.id });
      unit.acted = true; unit.moved = true;
      continue;
    }
    for (const kind of ['slow', 'bless', 'hexed']) {
      if (unit.status[kind]) tickStatus(unit, kind);
    }
    return events;
  }
}

function tickStatus(unit, kind) {
  unit.status[kind] -= 1;
  if (unit.status[kind] <= 0) delete unit.status[kind];
}
export function addStatus(unit, kind, rounds) {
  if (kind === 'burn' && unit.cls === 'raider') return false;
  if (kind === 'poison' && unit.cls === 'hexer') return false;
  unit.status[kind] = Math.max(unit.status[kind] || 0, rounds);
  return true;
}

// Dijkstra over terrain costs; enemies block, allies may be passed through.
export function reachableTiles(state, unit) {
  const budget = effectiveMove(unit);
  const best = new Map([[key(unit.x, unit.y), { x: unit.x, y: unit.y, cost: 0, from: null }]]);
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    if (cur.cost > best.get(key(cur.x, cur.y)).cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const terrain = terrainAt(state, x, y);
      if (!terrain.pass) continue;
      const occupant = unitAt(state, x, y);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + terrain.cost;
      if (cost > budget) continue;
      const k = key(x, y);
      if (!best.has(k) || cost < best.get(k).cost) {
        best.set(k, { x, y, cost, from: key(cur.x, cur.y) });
        frontier.push({ x, y, cost });
      }
    }
  }
  // Cannot end a move on an occupied tile (except its own start).
  for (const [k, tile] of [...best]) {
    const occupant = unitAt(state, tile.x, tile.y);
    if (occupant && occupant !== unit) best.delete(k);
  }
  return best;
}

export function pathTo(reachable, x, y) {
  const path = [];
  let k = key(x, y);
  while (k) {
    const tile = reachable.get(k);
    if (!tile) return null;
    path.unshift({ x: tile.x, y: tile.y });
    k = tile.from;
  }
  return path;
}

// Every tile a unit could strike from a given position (for range display).
export function strikeTiles(state, unit, from, rangeOverride) {
  const [lo, hi] = rangeOverride || effectiveRange(state, unit, from);
  const tiles = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = Math.abs(x - from.x) + Math.abs(y - from.y);
    if (d >= lo && d <= hi) tiles.push({ x, y });
  }
  return tiles;
}

export function targetsFrom(state, unit, from, rangeOverride, ally) {
  const [lo, hi] = rangeOverride || effectiveRange(state, unit, from);
  return living(state).filter((other) => {
    if (ally ? other.side !== unit.side : other.side === unit.side) return false;
    const d = Math.abs(other.x - from.x) + Math.abs(other.y - from.y);
    return d >= lo && d <= hi;
  });
}

export function hitChance(state, attacker, defender) {
  let hit = 92;
  if (attacker.cls === 'archer') hit += 15;
  if (attacker.cls === 'crossbow' && !attacker.moved) hit += 10;
  hit -= terrainAt(state, defender.x, defender.y).evade;
  if (tileAt(state, attacker.x, attacker.y) === 'H') hit += 5;
  return Math.max(35, Math.min(100, hit));
}
export function critChance(attacker) {
  return attacker.cls === 'archer' ? 20 : 10;
}
export function rawDamage(state, attacker, defender, bonus) {
  let dmg = effectiveAtk(attacker) + (bonus || 0) - defender.def
    - terrainAt(state, defender.x, defender.y).def;
  if (defender.cls === 'knight') dmg -= 2;
  if (defender.cls === 'brute') dmg -= 1;
  return Math.max(1, dmg);
}

export function forecast(state, attacker, defender, bonus) {
  const dmg = rawDamage(state, attacker, defender, bonus);
  const hit = hitChance(state, attacker, defender);
  const [lo, hi] = effectiveRange(state, defender);
  const d = dist(attacker, defender);
  const canCounter = defender.alive && d >= lo && d <= hi;
  return {
    dmg, hit, crit: critChance(attacker),
    lethal: dmg >= defender.hp + defender.shield,
    counter: canCounter ? {
      dmg: rawDamage(state, defender, attacker, 0),
      hit: hitChance(state, defender, attacker),
    } : null,
  };
}

// Applies damage through shields; returns HP actually lost. Handles death/enrage.
export function dealDamage(state, target, amount, source, piercing) {
  let remaining = amount;
  if (!piercing && target.shield > 0) {
    const soaked = Math.min(target.shield, remaining);
    target.shield -= soaked;
    remaining -= soaked;
    if (target.shield <= 0) delete target.status.shield;
  }
  const lost = Math.min(target.hp, remaining);
  target.hp -= lost;
  if (source) source.damageDealt += lost;
  if (target.hp <= 0 && target.alive) {
    target.alive = false;
    target.hp = 0;
    if (source) source.kills += 1;
    log(state, target.name + ' falls!');
  } else if (target.cls === 'tyrant' && !target.enraged && target.hp <= target.maxHp / 2) {
    target.enraged = true;
    log(state, 'Vesskar enrages — the low tide rises!');
  }
  return lost;
}

function strike(state, attacker, defender, bonus, events, opts) {
  const options = opts || {};
  const hit = state.rng() * 100 < hitChance(state, attacker, defender);
  if (!hit) {
    events.push({ type: 'miss', from: attacker.id, to: defender.id });
    log(state, attacker.name + ' misses ' + defender.name + '.');
    return 0;
  }
  const crit = state.rng() * 100 < critChance(attacker);
  let dmg = rawDamage(state, attacker, defender, bonus);
  if (options.scale) dmg = Math.max(1, Math.round(dmg * options.scale));
  if (crit) dmg = Math.round(dmg * 1.5);
  const dealt = dealDamage(state, defender, dmg, attacker, false);
  events.push({ type: 'hit', from: attacker.id, to: defender.id, amount: dealt, crit,
    x: defender.x, y: defender.y, ranged: attacker.range[1] > 1 });
  log(state, attacker.name + ' hits ' + defender.name + ' for ' + dealt + (crit ? ' (critical!)' : '') + '.');
  if (attacker.cls === 'sage' && defender.alive && addStatus(defender, 'burn', 2)) {
    events.push({ type: 'status', unit: defender.id, kind: 'burn' });
  }
  if (!defender.alive) events.push({ type: 'death', unit: defender.id, x: defender.x, y: defender.y });
  return dealt;
}

// Basic attack plus a counterattack if the defender survives in range.
export function performAttack(state, attacker, defender) {
  const events = [];
  strike(state, attacker, defender, 0, events);
  if (defender.alive && attacker.alive) {
    const [lo, hi] = effectiveRange(state, defender);
    const d = dist(attacker, defender);
    if (d >= lo && d <= hi) {
      events.push({ type: 'counter', unit: defender.id });
      strike(state, defender, attacker, 0, events);
    }
  }
  attacker.acted = true;
  checkEnd(state);
  return events;
}

export function abilityReady(unit) { return unit.cooldown <= 0; }
export function abilityRange(state, unit) {
  const ability = CLASSES[unit.cls].ability;
  const [lo, hi] = ability.range;
  const hill = tileAt(state, unit.x, unit.y) === 'H' && hi > 1;
  return [lo, hi + (hill ? 1 : 0)];
}

// Signature abilities. target is a unit (or a tile for area abilities).
export function performAbility(state, unit, target) {
  const events = [];
  const ability = CLASSES[unit.cls].ability;
  unit.cooldown = ability.cooldown;
  unit.acted = true;
  log(state, unit.name + ' uses ' + ability.name + '!');
  events.push({ type: 'ability', unit: unit.id, ability: ability.id, x: target.x, y: target.y });
  switch (ability.id) {
    case 'aegis': {
      strike(state, unit, target, 2, events);
      if (target.alive && state.rng() < 0.65) {
        addStatus(target, 'stun', 1);
        events.push({ type: 'status', unit: target.id, kind: 'stun' });
        log(state, target.name + ' is stunned by the slam.');
      }
      unit.shield += 8; unit.status.shield = 99;
      events.push({ type: 'shield', unit: unit.id, amount: 8 });
      break;
    }
    case 'rain': {
      for (const foe of living(state, 'foe').concat(living(state, 'hero')).filter(
        (u) => u.side !== unit.side && Math.abs(u.x - target.x) <= 1 && Math.abs(u.y - target.y) <= 1)) {
        strike(state, unit, foe, 0, events, { scale: 0.7 });
      }
      break;
    }
    case 'chain': {
      strike(state, unit, target, 1, events);
      let from = target;
      const struck = new Set([target.id]);
      for (let jump = 0; jump < 2; jump++) {
        const next = living(state).filter((u) => u.side !== unit.side && !struck.has(u.id)
          && dist(from, u) <= 2).sort((a, b) => dist(from, a) - dist(from, b))[0];
        if (!next) break;
        struck.add(next.id);
        events.push({ type: 'arc', from: from.id, to: next.id });
        strike(state, unit, next, 0, events, { scale: 0.6 });
        from = next;
      }
      break;
    }
    case 'mend': {
      const healed = Math.min(target.maxHp - target.hp, 14);
      target.hp += healed;
      unit.healingDone += healed;
      addStatus(target, 'bless', 2);
      target.shield += 6; target.status.shield = 99;
      events.push({ type: 'heal', unit: target.id, amount: healed });
      log(state, unit.name + ' mends ' + target.name + ' for ' + healed + ' HP and blesses them.');
      break;
    }
    case 'lunge': {
      strike(state, unit, target, 4, events);
      if (target.alive && addStatus(target, 'poison', 2)) {
        events.push({ type: 'status', unit: target.id, kind: 'poison' });
      }
      break;
    }
    case 'pin': {
      strike(state, unit, target, 1, events);
      if (target.alive) {
        addStatus(target, 'slow', 2);
        events.push({ type: 'status', unit: target.id, kind: 'slow' });
        log(state, target.name + ' is pinned and slowed.');
      }
      break;
    }
    case 'hex': {
      strike(state, unit, target, 0, events);
      if (target.alive) {
        addStatus(target, 'poison', 2);
        addStatus(target, 'hexed', 2);
        events.push({ type: 'status', unit: target.id, kind: 'hexed' });
        log(state, target.name + ' is hexed by the brine.');
      }
      break;
    }
    case 'smash': {
      strike(state, unit, target, 5, events);
      if (target.alive && state.rng() < 0.5) {
        addStatus(target, 'stun', 1);
        events.push({ type: 'status', unit: target.id, kind: 'stun' });
      }
      break;
    }
    case 'tidal': {
      for (const foe of living(state).filter((u) => u.side !== unit.side
        && Math.abs(u.x - target.x) <= 1 && Math.abs(u.y - target.y) <= 1)) {
        strike(state, unit, foe, 3, events, { scale: 0.85 });
      }
      break;
    }
    default: break;
  }
  checkEnd(state);
  return events;
}

export function moveUnit(state, unit, x, y) {
  unit.x = x; unit.y = y; unit.moved = true;
}

export function checkEnd(state) {
  if (state.over) return state.over;
  const heroes = living(state, 'hero');
  const foes = living(state, 'foe');
  const boss = state.units.find((u) => u.cls === 'tyrant');
  if (boss && !boss.alive) state.over = 'victory';
  else if (foes.length === 0) state.over = 'victory';
  else if (heroes.length === 0) state.over = 'defeat';
  else if (state.missionIndex === 0 && !heroes.some((u) => u.cls === 'knight')) state.over = 'defeat';
  else if (state.missionIndex === 1 && heroes.length < 2 && foes.length > 0) state.over = 'defeat';
  if (state.over) log(state, state.over === 'victory' ? 'Victory! The banner holds.' : 'Defeat — the tide takes the court.');
  return state.over;
}

export function battleStats(state) {
  const heroes = state.units.filter((u) => u.side === 'hero');
  const fallen = heroes.filter((u) => !u.alive).length;
  let stars = 0;
  if (state.over === 'victory') {
    stars = 1 + (fallen === 0 ? 1 : 0) + (state.round <= state.mission.par ? 1 : 0);
  }
  return {
    rounds: state.round, fallen, stars,
    damage: heroes.reduce((sum, u) => sum + u.damageDealt, 0),
    healing: heroes.reduce((sum, u) => sum + u.healingDone, 0),
    kills: heroes.reduce((sum, u) => sum + u.kills, 0),
  };
}

// --- AI ---------------------------------------------------------------------
// Scores every reachable tile against every action available from it, then
// picks the best. Used for enemies and for headless auto-play tests.
// Path distance (through terrain, around water and walls) from every tile to
// the nearest foe, so the AI crosses bridges instead of hugging the channel.
function foeDistanceField(state, foes) {
  const field = new Map();
  const frontier = [];
  for (const foe of foes) {
    field.set(key(foe.x, foe.y), 0);
    frontier.push({ x: foe.x, y: foe.y, cost: 0 });
  }
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    if (cur.cost > field.get(key(cur.x, cur.y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const terrain = terrainAt(state, x, y);
      if (!terrain.pass) continue;
      const cost = cur.cost + terrain.cost;
      const k = key(x, y);
      if (!field.has(k) || cost < field.get(k)) {
        field.set(k, cost);
        frontier.push({ x, y, cost });
      }
    }
  }
  return field;
}

export function decideAction(state, unit) {
  const reachable = reachableTiles(state, unit);
  const foes = living(state).filter((u) => u.side !== unit.side);
  const foeField = foeDistanceField(state, foes);
  const allies = living(state, unit.side);
  const ability = CLASSES[unit.cls].ability;
  let best = null;

  const consider = (score, plan) => {
    if (!best || score > best.score) best = { score, ...plan };
  };

  for (const tile of reachable.values()) {
    const pos = { x: tile.x, y: tile.y };
    const terrainDef = terrainAt(state, tile.x, tile.y).def;
    const nearestFoe = foeField.get(key(pos.x, pos.y)) ?? 99;
    let base = terrainDef * 2.2 - tile.cost * 0.15;
    // Melee units press forward; ranged units keep a respectful distance.
    if (unit.range[1] === 1) base -= nearestFoe * 1.6;
    else base -= Math.abs(nearestFoe - 3) * 1.1;
    // Exposure: standing where many foes can hit back is costly when hurt.
    const exposed = foes.filter((f) => dist(pos, f) <= f.mov + f.range[1]).length;
    base -= exposed * (unit.hp < unit.maxHp * 0.4 ? 2.4 : 0.9);

    // Basic attacks from here.
    for (const foe of targetsFrom(state, unit, pos)) {
      const saved = { x: unit.x, y: unit.y };
      unit.x = pos.x; unit.y = pos.y;
      const f = forecast(state, unit, foe);
      unit.x = saved.x; unit.y = saved.y;
      let score = base + (f.dmg * f.hit) / 10;
      if (f.lethal) score += 26;
      if (f.counter) score -= (f.counter.dmg * f.counter.hit) / 16;
      score += (1 - foe.hp / foe.maxHp) * 5;
      consider(score, { dest: pos, kind: 'attack', targetId: foe.id });
    }

    if (abilityReady(unit)) {
      const range = abilityRangeFrom(state, unit, pos);
      if (ability.ally) {
        for (const ally of allies) {
          const d = dist(pos, ally);
          if (d < range[0] || d > range[1]) continue;
          const missing = ally.maxHp - ally.hp;
          if (missing < 5 && ally.shield > 0) continue;
          consider(base + Math.min(14, missing) * 1.5 + (ally.hp < ally.maxHp * 0.35 ? 12 : 0),
            { dest: pos, kind: 'ability', targetId: ally.id });
        }
      } else if (ability.id === 'rain' || ability.id === 'tidal') {
        for (const foe of foes) {
          const d = dist(pos, foe);
          if (d < range[0] || d > range[1]) continue;
          const caught = foes.filter((f) => Math.abs(f.x - foe.x) <= 1 && Math.abs(f.y - foe.y) <= 1);
          const value = caught.reduce((sum, f) => sum + Math.min(f.hp, rawDamage(state, unit, f, 0) * 0.75), 0);
          if (caught.length >= 2 || ability.id === 'tidal') {
            consider(base + value * 1.15, { dest: pos, kind: 'ability', targetId: foe.id });
          }
        }
      } else {
        for (const foe of foes) {
          const d = dist(pos, foe);
          if (d < range[0] || d > range[1]) continue;
          let score = base + rawDamage(state, unit, foe, 2) * 1.05;
          if (ability.id === 'chain') {
            score += foes.filter((f) => f !== foe && dist(foe, f) <= 2).length * 6;
          }
          if (foe.hp <= rawDamage(state, unit, foe, 2)) score += 24;
          consider(score, { dest: pos, kind: 'ability', targetId: foe.id });
        }
      }
    }

    // Waiting in good terrain is a real option when nothing better exists.
    consider(base - 4, { dest: pos, kind: 'wait', targetId: null });
  }
  return best;
}

function abilityRangeFrom(state, unit, pos) {
  const ability = CLASSES[unit.cls].ability;
  const [lo, hi] = ability.range;
  const hill = tileAt(state, pos.x, pos.y) === 'H' && hi > 1;
  return [lo, hi + (hill ? 1 : 0)];
}

// Runs one full AI activation; returns animation events.
export function runAiTurn(state, unit) {
  const plan = decideAction(state, unit);
  const events = [];
  if (!plan) { unit.acted = true; return events; }
  const reachable = reachableTiles(state, unit);
  const path = pathTo(reachable, plan.dest.x, plan.dest.y) || [{ x: unit.x, y: unit.y }];
  if (path.length > 1) events.push({ type: 'move', unit: unit.id, path });
  moveUnit(state, unit, plan.dest.x, plan.dest.y);
  if (plan.kind === 'attack') {
    events.push(...performAttack(state, unit, unitById(state, plan.targetId)));
  } else if (plan.kind === 'ability') {
    events.push(...performAbility(state, unit, unitById(state, plan.targetId)));
  } else {
    unit.acted = true;
    log(state, unit.name + ' holds position.');
  }
  return events;
}
