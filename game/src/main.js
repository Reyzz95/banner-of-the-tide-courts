// Banner of the Tide Courts — game flow, input, animation sequencing and
// the staged screenshot states (?shot=battle|title|ability|boss).

import { CLASSES, MISSIONS } from './data.js';
import {
  abilityRange, abilityReady, activeUnit, advance, battleStats, createBattle,
  forecast, living, log, moveUnit, pathTo, performAbility, performAttack,
  reachableTiles, runAiTurn, strikeTiles, targetsFrom, unitAt, unitById,
} from './engine.js';
import { drawBattle, drawTitle, pixelToTile, tileCenter } from './render.js';
import { isMuted, setMuted, sfx, startAmbience } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const shotSeed = Number(params.get('seed') || 7);

const view = {
  screen: 'title',
  battle: null,
  phase: 'move',
  reachable: null,
  strikeSet: null,
  pathPreview: null,
  pendingAction: null,
  hoverTile: null,
  cursor: { x: 1, y: 4 },
  mouse: null,
  buttons: [],
  effects: [],
  floaters: [],
  animating: false,
  help: false,
  muted: false,
  inspect: null,
  forecast: null,
  banner: null,
  endStats: null,
  canUndo: false,
  unlocked: 0,
  stars: [0, 0, 0],
  level: 1,
  unitPos(unit) {
    return animPos.get(unit.id) || tileCenter(unit.x, unit.y);
  },
};
const animPos = new Map();
let undoState = null;
let nowMs = 0;

function loadCampaign() {
  try {
    const saved = JSON.parse(localStorage.getItem('banner-of-the-tide-courts') || 'null');
    if (saved) {
      view.unlocked = Math.min(2, saved.unlocked || 0);
      view.stars = saved.stars || [0, 0, 0];
      view.level = Math.min(4, saved.level || 1);
    }
  } catch (err) { /* private mode: campaign simply does not persist */ }
}
function saveCampaign() {
  if (shot) return;
  try {
    localStorage.setItem('banner-of-the-tide-courts', JSON.stringify({
      unlocked: view.unlocked, stars: view.stars, level: view.level,
    }));
  } catch (err) { /* ignore */ }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, shot ? 0 : ms));
function addEffect(kind, x, y, extra) {
  view.effects.push({ kind, x, y, start: nowMs, span: 720, seed: Math.random(), ...(extra || {}) });
}
function addFloater(x, y, text, color, big) {
  view.floaters.push({ x, y, text, color, big, start: nowMs, span: 1150 });
}
function showBanner(title, sub, color) {
  view.banner = { title, sub, color, until: nowMs + 1500, span: 1500 };
}

// --- Battle flow -------------------------------------------------------------
function startBattle(missionIndex, seed) {
  view.battle = createBattle(missionIndex, view.level, seed || (Date.now() % 100000));
  view.screen = 'battle';
  view.endStats = null;
  view.effects = [];
  view.floaters = [];
  animPos.clear();
  showBanner(MISSIONS[missionIndex].title, MISSIONS[missionIndex].objective);
  sfx.turn();
  beginActivation([]);
}

function refreshMovePhase() {
  const state = view.battle;
  const active = activeUnit(state);
  view.phase = 'move';
  view.pendingAction = null;
  view.reachable = active && !active.moved ? reachableTiles(state, active) : null;
  view.strikeSet = active ? strikeTiles(state, active, active) : null;
  view.canUndo = Boolean(undoState);
  updateHover();
}

function refreshActionPhase() {
  view.phase = 'action';
  view.pendingAction = null;
  view.reachable = null;
  view.strikeSet = null;
  view.pathPreview = null;
  view.canUndo = Boolean(undoState);
}

function chooseAction(kind) {
  const state = view.battle;
  const active = activeUnit(state);
  if (!active || active.side !== 'hero' || view.animating) return;
  const ability = CLASSES[active.cls].ability;
  if (kind === 'ability' && !abilityReady(active)) { sfx.deny(); return; }
  const range = kind === 'ability' ? abilityRange(state, active) : undefined;
  const ally = kind === 'ability' && ability.ally;
  const targets = targetsFrom(state, active, active, range, ally);
  const area = kind === 'ability' && (ability.id === 'rain' || ability.id === 'tidal');
  if (targets.length === 0 && !area) {
    sfx.deny();
    log(state, 'No ' + (ally ? 'ally' : 'foe') + ' in range for ' + (kind === 'ability' ? ability.name : 'an attack') + '.');
    return;
  }
  view.pendingAction = { kind, ally, area };
  view.phase = 'target';
  view.reachable = null;
  view.strikeSet = strikeTiles(state, active, active, range);
  sfx.select();
}

async function animateMove(unit, path) {
  if (!path || path.length < 2) return;
  sfx.move();
  const start = tileCenter(path[0].x, path[0].y);
  animPos.set(unit.id, { ...start });
  for (let i = 1; i < path.length; i++) {
    const from = tileCenter(path[i - 1].x, path[i - 1].y);
    const to = tileCenter(path[i].x, path[i].y);
    const t0 = performance.now();
    const dur = 130;
    await new Promise((resolve) => {
      const step = () => {
        const t = Math.min(1, (performance.now() - t0) / dur);
        animPos.set(unit.id, {
          x: from.x + (to.x - from.x) * t,
          y: from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * 7,
        });
        // Timer-driven (not rAF) so a move always completes, even if the
        // tab is backgrounded and animation frames are paused.
        if (t < 1 && !shot) setTimeout(step, 16); else resolve();
      };
      step();
    });
  }
  animPos.delete(unit.id);
}

// Plays back engine events with projectiles, slashes, bursts and numbers.
async function animateEvents(events) {
  const state = view.battle;
  for (const ev of events) {
    if (ev.type === 'move') {
      const unit = unitById(state, ev.unit);
      if (unit) await animateMove(unit, ev.path);
    } else if (ev.type === 'ability') {
      const unit = unitById(state, ev.unit);
      const c = tileCenter(ev.x, ev.y);
      if (ev.ability === 'rain') { addEffect('volley', c.x, c.y); sfx.bow(); await sleep(520); }
      else if (ev.ability === 'tidal') { addEffect('wave', c.x, c.y, { color: 'rgba(84,216,240,A)', span: 950 }); sfx.thunder(); await sleep(560); }
      else if (ev.ability === 'chain') { sfx.thunder(); await sleep(240); }
      else if (ev.ability === 'mend') { addEffect('healburst', c.x, c.y, { color: 'rgba(140,255,170,A)' }); sfx.heal(); await sleep(420); }
      else if (unit && unit.range[1] > 1) { sfx.magic(); await sleep(240); }
      else { sfx.sword(); await sleep(220); }
    } else if (ev.type === 'hit') {
      const from = unitById(state, ev.from);
      const c = tileCenter(ev.x, ev.y);
      if (ev.ranged && from) {
        const fc = tileCenter(from.x, from.y);
        addEffect('projectile', fc.x, fc.y - 18, { tx: c.x, ty: c.y - 14, span: 300 });
        await sleep(300);
      } else {
        addEffect('slash', c.x, c.y - 12);
        await sleep(200);
      }
      addEffect('burst', c.x, c.y, { color: ev.crit ? 'rgba(255,190,80,A)' : 'rgba(255,120,90,A)' });
      addFloater(c.x, c.y, (ev.crit ? 'CRIT ' : '') + '-' + ev.amount,
        ev.crit ? '#ffd94d' : '#ff9a7a', ev.crit);
      if (ev.crit) sfx.crit(); else sfx.hit();
      await sleep(330);
    } else if (ev.type === 'miss') {
      const target = unitById(state, ev.to);
      if (target) {
        const c = tileCenter(target.x, target.y);
        addFloater(c.x, c.y, 'MISS', '#cfe3ee');
      }
      sfx.miss();
      await sleep(300);
    } else if (ev.type === 'heal') {
      const target = unitById(state, ev.unit);
      if (target) {
        const c = tileCenter(target.x, target.y);
        addFloater(c.x, c.y, '+' + ev.amount + ' HP', '#8fe8a8', true);
      }
      await sleep(360);
    } else if (ev.type === 'shield') {
      const target = unitById(state, ev.unit);
      if (target) {
        const c = tileCenter(target.x, target.y);
        addEffect('burst', c.x, c.y, { color: 'rgba(159,232,255,A)' });
        addFloater(c.x, c.y, 'SHIELD +' + ev.amount, '#9fe8ff');
      }
      sfx.shield();
      await sleep(320);
    } else if (ev.type === 'status') {
      const target = unitById(state, ev.unit);
      if (target) {
        const c = tileCenter(target.x, target.y);
        const labels = { burn: 'BURNING', poison: 'POISONED', stun: 'STUNNED', slow: 'SLOWED', hexed: 'HEXED' };
        addFloater(c.x, c.y, labels[ev.kind] || ev.kind.toUpperCase(), '#ffd94d');
      }
      await sleep(300);
    } else if (ev.type === 'dot') {
      const target = unitById(state, ev.unit);
      if (target) {
        const c = tileCenter(target.x, target.y);
        addFloater(c.x, c.y, '-' + ev.amount + ' ' + ev.kind.toUpperCase(),
          ev.kind === 'burn' ? '#ff8a3c' : '#8fe05a');
      }
      await sleep(340);
    } else if (ev.type === 'arc') {
      const a = unitById(state, ev.from);
      const b = unitById(state, ev.to);
      if (a && b) {
        const ac = tileCenter(a.x, a.y);
        const bc = tileCenter(b.x, b.y);
        addEffect('arc', ac.x, ac.y - 16, { tx: bc.x, ty: bc.y - 16, span: 420 });
      }
      sfx.magic();
      await sleep(300);
    } else if (ev.type === 'death') {
      if (ev.x !== undefined) {
        const c = tileCenter(ev.x, ev.y);
        addEffect('burst', c.x, c.y, { color: 'rgba(255,220,150,A)', span: 900 });
        addFloater(c.x, c.y, 'FALLEN', '#ffffff', true);
      }
      sfx.death();
      await sleep(460);
    } else if (ev.type === 'stunned') {
      const target = unitById(state, ev.unit);
      if (target) {
        const c = tileCenter(target.x, target.y);
        addFloater(c.x, c.y, 'STUNNED', '#ffd94d', true);
      }
      await sleep(420);
    } else if (ev.type === 'counter') {
      await sleep(160);
    }
  }
}

async function beginActivation(events) {
  const state = view.battle;
  view.animating = true;
  await animateEvents(events);
  view.animating = false;
  if (state.over) return finishBattle();
  const active = activeUnit(state);
  if (!active) return;
  undoState = null;
  view.cursor = { x: active.x, y: active.y };
  if (active.side === 'foe') {
    view.phase = 'enemy';
    view.reachable = null;
    view.strikeSet = null;
    sfx.enemyTurn();
    await sleep(620);
    view.animating = true;
    const aiEvents = runAiTurn(state, active);
    await animateEvents(aiEvents);
    view.animating = false;
    if (state.over) return finishBattle();
    return beginActivation(advance(state));
  }
  sfx.turn();
  refreshMovePhase();
}

async function endHeroTurn() {
  const state = view.battle;
  view.pendingAction = null;
  view.reachable = null;
  view.strikeSet = null;
  if (state.over) return finishBattle();
  return beginActivation(advance(state));
}

function finishBattle() {
  const state = view.battle;
  view.endStats = battleStats(state);
  view.phase = 'over';
  if (state.over === 'victory') {
    sfx.victory();
    const idx = state.missionIndex;
    view.stars[idx] = Math.max(view.stars[idx] || 0, view.endStats.stars);
    view.unlocked = Math.max(view.unlocked, Math.min(2, idx + 1));
    view.level = Math.min(4, Math.max(view.level, idx + 2));
    saveCampaign();
  } else {
    sfx.defeat();
  }
}

async function heroMoveTo(tile) {
  const state = view.battle;
  const active = activeUnit(state);
  const path = pathTo(view.reachable, tile.x, tile.y);
  if (!path) return;
  undoState = { x: active.x, y: active.y };
  view.animating = true;
  view.reachable = null;
  view.strikeSet = null;
  view.pathPreview = null;
  await animateMove(active, path);
  moveUnit(state, active, tile.x, tile.y);
  view.animating = false;
  refreshActionPhase();
}

async function heroActOn(targetUnit) {
  const state = view.battle;
  const active = activeUnit(state);
  const action = view.pendingAction;
  view.animating = true;
  view.strikeSet = null;
  undoState = null;
  view.canUndo = false;
  const events = action.kind === 'ability'
    ? performAbility(state, active, targetUnit)
    : performAttack(state, active, targetUnit);
  await animateEvents(events);
  view.animating = false;
  return endHeroTurn();
}

function handleTile(tile) {
  const state = view.battle;
  if (!state || state.over || view.animating || view.help) return;
  const active = activeUnit(state);
  if (!active || active.side !== 'hero') return;
  const clicked = unitAt(state, tile.x, tile.y);
  if (view.phase === 'move') {
    if (clicked && clicked.side === 'foe') {
      const targets = targetsFrom(state, active, active);
      if (targets.includes(clicked)) {
        view.pendingAction = { kind: 'attack', ally: false, area: false };
        heroActOn(clicked);
        return;
      }
    }
    if (clicked === active) { refreshActionPhase(); sfx.select(); return; }
    if (view.reachable && view.reachable.has(tile.x + ',' + tile.y)) {
      if (tile.x === active.x && tile.y === active.y) refreshActionPhase();
      else heroMoveTo(tile);
      return;
    }
    sfx.deny();
  } else if (view.phase === 'target') {
    const inStrike = view.strikeSet
      && view.strikeSet.some((t) => t.x === tile.x && t.y === tile.y);
    if (!inStrike) { sfx.deny(); return; }
    if (view.pendingAction.area) {
      // Area abilities target a tile; anchor on the nearest foe there, or the tile itself.
      const anchor = clicked && clicked.side !== active.side
        ? clicked : { x: tile.x, y: tile.y };
      heroActOn(anchor);
      return;
    }
    if (!clicked) { sfx.deny(); return; }
    if (view.pendingAction.ally && clicked.side !== active.side) { sfx.deny(); return; }
    if (!view.pendingAction.ally && clicked.side === active.side) { sfx.deny(); return; }
    heroActOn(clicked);
  }
}

function handleButton(id, data) {
  startAmbience();
  if (id === 'help') { view.help = true; sfx.select(); return; }
  if (id === 'close-help') { view.help = false; sfx.select(); return; }
  if (id === 'mute') {
    view.muted = !view.muted;
    setMuted(view.muted);
    return;
  }
  if (id === 'mission') { startBattle(data); return; }
  if (id === 'to-title') { view.screen = 'title'; view.battle = null; return; }
  if (id === 'retry') { startBattle(view.battle.missionIndex); return; }
  if (id === 'next-mission') { startBattle(view.battle.missionIndex + 1); return; }
  if (view.animating || !view.battle) return;
  if (id === 'act-attack') chooseAction('attack');
  else if (id === 'act-ability') chooseAction('ability');
  else if (id === 'act-wait') {
    const active = activeUnit(view.battle);
    if (active && active.side === 'hero') {
      log(view.battle, active.name + ' waits, banner held high.');
      active.acted = true;
      endHeroTurn();
    }
  } else if (id === 'act-undo' && undoState) {
    const active = activeUnit(view.battle);
    active.x = undoState.x; active.y = undoState.y; active.moved = false;
    undoState = null;
    sfx.select();
    refreshMovePhase();
  }
}

function updateHover() {
  const state = view.battle;
  view.inspect = null;
  view.forecast = null;
  view.pathPreview = null;
  if (!state) return;
  const tile = view.hoverTile || view.cursor;
  if (!tile) return;
  const hovered = unitAt(state, tile.x, tile.y);
  const active = activeUnit(state);
  if (hovered) view.inspect = hovered;
  if (active && active.side === 'hero' && !state.over) {
    if (view.phase === 'move' && view.reachable
      && view.reachable.has(tile.x + ',' + tile.y)) {
      view.pathPreview = pathTo(view.reachable, tile.x, tile.y);
    }
    const wantsForecast = hovered && hovered.side === 'foe'
      && (view.phase === 'move' || (view.phase === 'target' && !view.pendingAction.ally));
    if (wantsForecast) {
      const range = view.phase === 'target' && view.pendingAction.kind === 'ability'
        ? abilityRange(state, active) : undefined;
      if (targetsFrom(state, active, active, range).includes(hovered)) {
        view.forecast = { attacker: active, defender: hovered, ...forecast(state, active, hovered) };
      }
    }
  }
}

// --- Input -------------------------------------------------------------------
function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (canvas.width / rect.width),
    y: (event.clientY - rect.top) * (canvas.height / rect.height),
  };
}
canvas.addEventListener('pointermove', (event) => {
  view.mouse = canvasPoint(event);
  view.hoverTile = view.screen === 'battle' ? pixelToTile(view.mouse.x, view.mouse.y) : null;
  if (view.hoverTile) view.cursor = { ...view.hoverTile };
  updateHover();
});
canvas.addEventListener('pointerdown', (event) => {
  startAmbience();
  const point = canvasPoint(event);
  view.mouse = point;
  const btn = [...view.buttons].reverse().find((b) =>
    point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h);
  if (btn) { handleButton(btn.id, btn.data); return; }
  if (view.screen === 'battle') {
    const tile = pixelToTile(point.x, point.y);
    if (tile) { view.cursor = tile; view.hoverTile = tile; updateHover(); handleTile(tile); }
  }
});
window.addEventListener('keydown', (event) => {
  const k = event.key.toLowerCase();
  if (k === 'h') { view.help = !view.help; return; }
  if (k === 'm') { view.muted = !view.muted; setMuted(view.muted); return; }
  if (view.help) { if (k === 'escape' || k === 'enter') view.help = false; return; }
  if (view.screen !== 'battle' || !view.battle) return;
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (moves[k]) {
    event.preventDefault();
    view.cursor = {
      x: Math.max(0, Math.min(11, view.cursor.x + moves[k][0])),
      y: Math.max(0, Math.min(8, view.cursor.y + moves[k][1])),
    };
    view.hoverTile = { ...view.cursor };
    updateHover();
  } else if (k === 'enter') {
    startAmbience();
    handleTile({ ...view.cursor });
  } else if (k === '1') chooseAction('attack');
  else if (k === '2') chooseAction('ability');
  else if (k === ' ') { event.preventDefault(); handleButton('act-wait'); }
  else if (k === 'escape') {
    if (view.phase === 'target') refreshActionPhase();
    else if (view.phase === 'action' && !activeUnit(view.battle).moved) refreshMovePhase();
  }
});

// --- Staged screenshot states (real renders of live game state) --------------
function stageUnit(state, name, x, y, hp, extra) {
  const unit = state.units.find((u) => u.name === name)
    || state.units.find((u) => u.cls === name);
  if (!unit) return null;
  unit.x = x; unit.y = y;
  if (hp !== undefined) unit.hp = hp;
  Object.assign(unit, extra || {});
  return unit;
}
function setActive(state, unit) {
  state.activeId = unit.id;
  state.queue = living(state)
    .filter((u) => u.id !== unit.id)
    .sort((a, b) => b.spd - a.spd)
    .map((u) => u.id);
  unit.moved = false; unit.acted = false;
}

function setupShot() {
  view.level = 3;
  if (shot === 'title') {
    view.screen = 'title';
    view.unlocked = 2;
    view.stars = [3, 2, 0];
    view.mouse = { x: 640, y: 520 };
    return;
  }
  if (shot === 'battle') {
    // Cover: the bridge fight mid-turn — blue move range, red strike tiles,
    // path preview, forecast and the turn-order bar all on screen.
    view.battle = createBattle(0, 3, shotSeed);
    view.screen = 'battle';
    const s = view.battle;
    s.round = 3;
    const maren = stageUnit(s, 'Ser Maren Vale', 5, 4, 29, { shield: 8, status: { shield: 99 } });
    stageUnit(s, 'Tamsin Shoal', 3, 2, 24);
    stageUnit(s, 'Odo Stormglass', 4, 6, 19);
    stageUnit(s, 'Sister Pell', 3, 5, 25, { status: { bless: 2 } });
    const captain = stageUnit(s, 'Raider Captain Rho', 6, 4, 17, { status: { burn: 2 } });
    stageUnit(s, 'crossbow', 9, 2, 22);
    stageUnit(s, 'hexer', 8, 6, 14);
    const raiders = s.units.filter((u) => u.name === 'Reef Raider');
    if (raiders[0]) { raiders[0].x = 8; raiders[0].y = 3; raiders[0].hp = 21; }
    if (raiders[1]) { raiders[1].x = 8; raiders[1].y = 5; raiders[1].hp = 26; }
    setActive(s, maren);
    log(s, 'Odo Stormglass hits Brine Hexer for 9. It is burning.');
    log(s, 'Ser Maren Vale — your move. Hold the shell bridge!');
    refreshMovePhase();
    view.hoverTile = { x: captain.x, y: captain.y };
    view.cursor = { ...view.hoverTile };
    view.pathPreview = pathTo(view.reachable, 6, 3);
    updateHover();
    view.pathPreview = pathTo(view.reachable, 6, 3);
    return;
  }
  if (shot === 'ability') {
    // Chain Storm mid-arc in the kelpwood.
    view.battle = createBattle(1, 3, shotSeed);
    view.screen = 'battle';
    const s = view.battle;
    s.round = 4;
    stageUnit(s, 'Ser Maren Vale', 6, 4, 31, { shield: 6, status: { shield: 99 } });
    stageUnit(s, 'Tamsin Shoal', 4, 2, 20);
    const odo = stageUnit(s, 'Odo Stormglass', 5, 5, 22);
    stageUnit(s, 'Sister Pell', 4, 6, 23);
    const brute = stageUnit(s, 'Hull Brute', 7, 4, 28, { status: { burn: 2 } });
    const hexer = s.units.find((u) => u.cls === 'hexer');
    if (hexer) { hexer.x = 8; hexer.y = 5; hexer.hp = 12; }
    stageUnit(s, 'crossbow', 9, 3, 18);
    const raiders = s.units.filter((u) => u.name === 'Reef Raider');
    if (raiders[0]) { raiders[0].x = 7; raiders[0].y = 6; raiders[0].hp = 15; raiders[0].status = { poison: 2 }; }
    if (raiders[1]) { raiders[1].x = 9; raiders[1].y = 7; }
    if (raiders[2]) { raiders[2].x = 8; raiders[2].y = 2; }
    setActive(s, odo);
    odo.moved = true;
    log(s, 'Hull Brute smashes Ser Maren Vale for 7. Her shield holds.');
    log(s, 'Odo Stormglass calls the Chain Storm!');
    view.phase = 'target';
    view.pendingAction = { kind: 'ability', ally: false, area: false };
    view.strikeSet = strikeTiles(s, odo, odo, abilityRange(s, odo));
    view.hoverTile = { x: brute.x, y: brute.y };
    view.cursor = { ...view.hoverTile };
    updateHover();
    const oc = tileCenter(odo.x, odo.y);
    const bc = tileCenter(brute.x, brute.y);
    const hc = tileCenter(hexer.x, hexer.y);
    view.effects.push(
      { kind: 'arc', x: oc.x, y: oc.y - 16, tx: bc.x, ty: bc.y - 16, start: -260, span: 900, seed: 0.4 },
      { kind: 'arc', x: bc.x, y: bc.y - 16, tx: hc.x, ty: hc.y - 16, start: -180, span: 900, seed: 0.7 },
      { kind: 'burst', x: bc.x, y: bc.y, color: 'rgba(183,140,255,A)', start: -220, span: 900, seed: 0.3 },
    );
    view.floaters.push(
      { x: bc.x, y: bc.y, text: 'CRIT -16', color: '#ffd94d', big: true, start: -300, span: 1600 },
      { x: hc.x, y: hc.y, text: '-7', color: '#c39bff', big: false, start: -160, span: 1600 },
    );
    return;
  }
  if (shot === 'boss') {
    // The Drowned Court: enraged tyrant, Rain of Arrows area preview.
    view.battle = createBattle(2, 4, shotSeed);
    view.screen = 'battle';
    const s = view.battle;
    s.round = 6;
    stageUnit(s, 'Ser Maren Vale', 7, 4, 24, { shield: 8, status: { shield: 99, bless: 2 } });
    const tamsin = stageUnit(s, 'Tamsin Shoal', 6, 2, 21);
    stageUnit(s, 'Odo Stormglass', 5, 6, 16);
    stageUnit(s, 'Sister Pell', 6, 6, 25);
    const tyrant = stageUnit(s, 'tyrant', 8, 4, 34, { enraged: true, status: { burn: 2 } });
    stageUnit(s, 'brute', 8, 3, 19);
    stageUnit(s, 'hexer', 10, 2, 21);
    stageUnit(s, 'crossbow', 10, 6, 13, { status: { slow: 2 } });
    const raiders = s.units.filter((u) => u.name === 'Court Raider');
    if (raiders[0]) { raiders[0].x = 8; raiders[0].y = 5; raiders[0].hp = 11; }
    if (raiders[1]) { raiders[1].x = 9; raiders[1].y = 6; raiders[1].hp = 26; }
    setActive(s, tamsin);
    tamsin.moved = true;
    log(s, 'Vesskar enrages — the low tide rises!');
    log(s, 'Tamsin Shoal looses Rain of Arrows over the throne!');
    view.phase = 'target';
    view.pendingAction = { kind: 'ability', ally: false, area: true };
    view.strikeSet = strikeTiles(s, tamsin, tamsin, abilityRange(s, tamsin));
    view.hoverTile = { x: tyrant.x, y: tyrant.y };
    view.cursor = { ...view.hoverTile };
    updateHover();
    const tc = tileCenter(tyrant.x, tyrant.y);
    view.effects.push(
      { kind: 'volley', x: tc.x, y: tc.y, start: -320, span: 1100, seed: 0.5 },
      { kind: 'wave', x: tc.x, y: tc.y, color: 'rgba(84,216,240,A)', start: -420, span: 1300, seed: 0.2 },
    );
    view.floaters.push(
      { x: tc.x, y: tc.y, text: '-9', color: '#ff9a7a', big: true, start: -260, span: 1600 },
    );
  }
}

// --- Main loop ---------------------------------------------------------------
function frame(time) {
  nowMs = shot ? 0 : time;
  view.effects = view.effects.filter((fx) => nowMs - fx.start < fx.span + 60);
  view.floaters = view.floaters.filter((fl) => nowMs - fl.start < fl.span + 60);
  if (view.screen === 'battle' && view.battle) drawBattle(ctx, view, shot ? 0 : time);
  else drawTitle(ctx, view, shot ? 4000 : time);
  requestAnimationFrame(frame);
}

loadCampaign();
if (shot) setupShot();
requestAnimationFrame(frame);

// Headless playtest hooks (also handy for curious players in the console).
window.__tide = { view, startBattle, createBattle, runAiTurn, advance, activeUnit };
