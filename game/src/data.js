// Banner of the Tide Courts — classes, terrain and the three campaign maps.
// Everything is original: the drowned courts, their banners and their wars.

export const COLS = 12;
export const ROWS = 9;

// Terrain: move cost to enter, defence (damage soaked + evasion), passability.
export const TERRAIN = {
  '.': { name: 'Court stone', cost: 1, def: 0, evade: 0,  pass: true,  note: 'Open ground.' },
  ',': { name: 'Salt grass',  cost: 1, def: 0, evade: 5,  pass: true,  note: 'Light cover, +5 evasion.' },
  'F': { name: 'Kelpwood',    cost: 2, def: 2, evade: 15, pass: true,  note: 'Forest: -2 damage taken, +15 evasion, slow to cross.' },
  'H': { name: 'Tide hill',   cost: 2, def: 1, evade: 10, pass: true,  note: 'High ground: +1 attack range, -1 damage taken.' },
  '~': { name: 'Deep channel',cost: 99,def: 0, evade: 0,  pass: false, note: 'Too deep to wade. Use a bridge.' },
  '=': { name: 'Shell bridge',cost: 1, def: 0, evade: 0,  pass: true,  note: 'A narrow crossing. Hold it or lose the court.' },
  '+': { name: 'Banner fort', cost: 1, def: 3, evade: 20, pass: true,  note: 'Fort: -3 damage taken, +20 evasion, heals 4 HP each round.' },
  '#': { name: 'Sunken wall', cost: 99,def: 0, evade: 0,  pass: false, note: 'Rubble of the old court. Impassable.' },
  's': { name: 'Wet sand',    cost: 2, def: 0, evade: 0,  pass: true,  note: 'Sucking sand slows movement.' },
};

// Unit classes. range is [min, max] in Manhattan tiles; spd drives initiative.
export const CLASSES = {
  knight: {
    name: 'Tide Knight', glyph: 'K', hp: 34, atk: 11, def: 4, mov: 4, spd: 6, range: [1, 1],
    weapon: 'Tidebrand sword', color: '#2e7fb8', trim: '#bfe6ff',
    ability: { id: 'aegis', name: 'Aegis Slam', cooldown: 3, range: [1, 1],
      text: 'Slam an adjacent foe: full damage, 65% stun, gain a 8 HP shield.' },
    passive: 'Bulwark: takes 2 less damage from every hit.',
  },
  archer: {
    name: 'Longbow of the Shoals', glyph: 'A', hp: 24, atk: 10, def: 1, mov: 5, spd: 9, range: [2, 4],
    weapon: 'Saltwood longbow', color: '#3f9e63', trim: '#d8ffd9',
    ability: { id: 'rain', name: 'Rain of Arrows', cooldown: 3, range: [2, 4],
      text: 'Loose a volley: 70% damage to every foe in a 3x3 area.' },
    passive: 'Deadeye: +15 hit chance, +10 crit chance.',
  },
  sage: {
    name: 'Storm Sage', glyph: 'S', hp: 22, atk: 12, def: 0, mov: 4, spd: 7, range: [1, 3],
    weapon: 'Stormglass staff', color: '#7b4fc9', trim: '#ecd9ff',
    ability: { id: 'chain', name: 'Chain Storm', cooldown: 3, range: [1, 3],
      text: 'Lightning arcs from the target to 2 nearby foes at 60% damage. Burns.' },
    passive: 'Emberhand: hits set foes burning for 3 damage a round.',
  },
  mender: {
    name: 'Court Mender', glyph: 'M', hp: 25, atk: 8, def: 2, mov: 5, spd: 8, range: [1, 2],
    weapon: 'Dawnwater censer', color: '#d8a13a', trim: '#fff3cf',
    ability: { id: 'mend', name: 'Mend & Bless', cooldown: 2, range: [0, 3], ally: true,
      text: 'Heal an ally for 14 HP and bless them: +3 attack, 6 HP shield.' },
    passive: 'Mercy: adjacent allies heal 3 HP at round start.',
  },
  raider: {
    name: 'Reef Raider', glyph: 'R', hp: 26, atk: 10, def: 2, mov: 5, spd: 8, range: [1, 1],
    weapon: 'Coral cutlass', color: '#c24a3a', trim: '#ffd9cf',
    ability: { id: 'lunge', name: 'Reef Lunge', cooldown: 3, range: [1, 1],
      text: 'A lunging cut: +4 damage and the target bleeds (poison).' },
    passive: 'Salt-cured: immune to burn.',
  },
  crossbow: {
    name: 'Wreck Crossbow', glyph: 'X', hp: 22, atk: 10, def: 1, mov: 4, spd: 7, range: [2, 4],
    weapon: 'Wreckwood crossbow', color: '#a03d5c', trim: '#ffd3e2',
    ability: { id: 'pin', name: 'Pinning Bolt', cooldown: 3, range: [2, 4],
      text: 'A bolt through the boot: damage and the target is slowed.' },
    passive: 'Patient aim: +10 hit chance if it did not move.',
  },
  hexer: {
    name: 'Brine Hexer', glyph: 'H', hp: 21, atk: 11, def: 0, mov: 4, spd: 8, range: [1, 3],
    weapon: 'Brine curse', color: '#5c3d99', trim: '#dccfff',
    ability: { id: 'hex', name: 'Drowning Hex', cooldown: 3, range: [1, 3],
      text: 'Curse a foe: damage, poison, and -3 attack while it lasts.' },
    passive: 'Brine skin: poisons others, shrugs off poison itself.',
  },
  brute: {
    name: 'Hull Brute', glyph: 'B', hp: 42, atk: 13, def: 3, mov: 3, spd: 4, range: [1, 1],
    weapon: 'Anchor maul', color: '#8a5a2b', trim: '#ffe3bd',
    ability: { id: 'smash', name: 'Anchor Smash', cooldown: 3, range: [1, 1],
      text: 'A maul swing that shakes the court: +5 damage, 50% stun.' },
    passive: 'Thick hide: takes 1 less damage from every hit.',
  },
  tyrant: {
    name: 'Vesskar, the Drowned Tyrant', glyph: 'V', hp: 78, atk: 15, def: 4, mov: 4, spd: 6, range: [1, 2],
    weapon: 'Sceptre of the Low Tide', color: '#173f5f', trim: '#9fe8ff', boss: true,
    ability: { id: 'tidal', name: 'Tidal Slam', cooldown: 3, range: [1, 2],
      text: 'The court floods: heavy damage to every foe around the target tile.' },
    passive: 'Drowned crown: at half health, enrages (+4 attack, +2 speed).',
  },
};

export const HEROES = [
  { cls: 'knight', name: 'Ser Maren Vale' },
  { cls: 'archer', name: 'Tamsin Shoal' },
  { cls: 'sage',   name: 'Odo Stormglass' },
  { cls: 'mender', name: 'Sister Pell' },
];

// Maps are 12x9. Player spawns and enemy spawns are listed per mission.
export const MISSIONS = [
  {
    id: 'bridge', title: 'I. The Shell Bridge', place: 'Lowwater Crossing',
    brief: 'Raiders hold the far bank. Cross the shell bridge, use the kelpwood, and break them before the tide turns.',
    objective: 'Defeat every raider. Ser Maren must survive.',
    map: [
      ',,FF..~~..F,',
      ',F...#~~.F..',
      '..H..F~~..H.',
      '.....,==,F..',
      '.+..,===...#',
      '.....,==..F.',
      '..F..F~~....',
      ',F....~~.H.F',
      ',,F..#~~..F,',
    ],
    heroes: [[1, 4], [0, 3], [0, 5], [1, 6]],
    foes: [
      { cls: 'raider', name: 'Raider Captain Rho', x: 9, y: 4 },
      { cls: 'raider', name: 'Reef Raider', x: 8, y: 3 },
      { cls: 'crossbow', name: 'Wreck Crossbow', x: 10, y: 2 },
      { cls: 'hexer', name: 'Brine Hexer', x: 10, y: 6 },
    ],
    par: 7,
  },
  {
    id: 'kelpwood', title: 'II. Ambush in the Kelpwood', place: 'The Drowned Forest',
    brief: 'The hexers sank the forest road. Hills give your bow extra reach; forts mend the wounded. Watch the brute.',
    objective: 'Defeat the ambush. Keep at least two heroes standing.',
    map: [
      'FF..H..FF..F',
      'F..##..F.H..',
      '..F....~~.F.',
      '.H.FF..==..+',
      '....F..~~F..',
      ',F...+.~~..F',
      '..##..F....H',
      'F..H..FF.#..',
      ',F....F...F,',
    ],
    heroes: [[1, 4], [0, 3], [0, 5], [1, 6]],
    foes: [
      { cls: 'brute', name: 'Hull Brute', x: 8, y: 4 },
      { cls: 'raider', name: 'Reef Raider', x: 7, y: 3 },
      { cls: 'crossbow', name: 'Wreck Crossbow', x: 10, y: 3 },
      { cls: 'hexer', name: 'Brine Hexer', x: 9, y: 6 },
      { cls: 'hexer', name: 'Brine Hexer', x: 10, y: 1 },
    ],
    par: 9,
  },
  {
    id: 'court', title: 'III. The Drowned Court', place: 'Throne of the Low Tide',
    brief: 'Vesskar sits the sunken throne and the court floods at his word. Spread out, burn him down, and raise the banner.',
    objective: 'Defeat Vesskar, the Drowned Tyrant.',
    map: [
      '#..F....F..#',
      '..H..++..H..',
      '.F..#..#..F.',
      '....~~~~....',
      '.+..====..+.',
      '....~~~~....',
      '.F..#..#..F.',
      '..H......H..',
      '#..F....F..#',
    ],
    heroes: [[1, 4], [0, 3], [0, 5], [1, 6]],
    foes: [
      { cls: 'tyrant', name: 'Vesskar, the Drowned Tyrant', x: 9, y: 4 },
      { cls: 'brute', name: 'Throne Brute', x: 8, y: 3 },
      { cls: 'hexer', name: 'Court Hexer', x: 10, y: 2 },
      { cls: 'crossbow', name: 'Court Crossbow', x: 10, y: 6 },
      { cls: 'raider', name: 'Court Raider', x: 8, y: 5 },
      { cls: 'raider', name: 'Court Raider', x: 7, y: 4 },
    ],
    par: 10,
  },
];

export const STATUS_INFO = {
  burn:   { label: 'Burning', color: '#ff8a3c', text: '3 damage at the start of its turn.' },
  poison: { label: 'Poisoned', color: '#8fe05a', text: '3 damage at the start of its turn.' },
  stun:   { label: 'Stunned', color: '#ffd94d', text: 'Skips its next turn.' },
  slow:   { label: 'Slowed', color: '#7cc7ff', text: '-2 movement, acts later.' },
  bless:  { label: 'Blessed', color: '#ffe9a3', text: '+3 attack.' },
  hexed:  { label: 'Hexed', color: '#c39bff', text: '-3 attack.' },
  shield: { label: 'Shielded', color: '#9fe8ff', text: 'Shield absorbs damage first.' },
};
