// Ember Isle — survive three days on a wild isle. (Polished visuals, v2.1)
// A tiny canvas survival game with no assets: gather wood, stone and berries,
// build a campfire and a shelter, eat to stay fed, and keep the wolves away.
// Controls: WASD or arrows to move, E gather, F eat a berry, B build campfire,
// N build shelter, R restart after the game ends.
// Night brings wolves; a lit campfire keeps them at bay.
const canvas = document.getElementById('game');
const pen = canvas.getContext('2d');
const VIEW_W = 960;
const VIEW_H = 540;
const FPS = 60;
const DAY_LENGTH_S = 45;
const DAYS_TO_WIN = 3;
const GATHER_RANGE = 55;
const FIRE_WOOD = 5, FIRE_STONE = 3, SHELTER_WOOD = 8;
const WOLF_SPAWN_CHANCE = 0.006; // per frame, at night, at most 3 wolves

const pressed = {};
const pointer = { x: VIEW_W / 2, y: VIEW_H / 2 };
let frame = 0; // drives flame flicker, water shimmer and cloud drift (visual only)

addEventListener('keydown', (ev) => {
  const key = ev.key.toLowerCase();
  pressed[key] = true;
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) ev.preventDefault();
  handleKey(key);
});
addEventListener('keyup', (ev) => { pressed[ev.key.toLowerCase()] = false; });
canvas.addEventListener('mousemove', (ev) => {
  const box = canvas.getBoundingClientRect();
  pointer.x = ev.clientX - box.left;
  pointer.y = ev.clientY - box.top;
});
canvas.addEventListener('click', () => collect());

function between(a, b) { return a + Math.random() * (b - a); }
function gap(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

// --- world state -------------------------------------------------------------
const world = {
  day: 1,
  clock: 0, // 0..1 through one day; 0 is dawn
  health: 100,
  hunger: 100,
  wood: 0,
  stone: 0,
  berries: 2,
  firesBuilt: 0,
  shelters: [],
  fires: [],
  wolves: [],
  gathered: 0,
  built: 0,
  finished: false,
  won: false,
  notice: '',
  noticeLeft: 0,
};
const hero = { x: VIEW_W / 2, y: VIEW_H / 2, r: 14, speed: 2.6, facing: 1 };

const NODE_TYPES = [
  { type: 'tree', color: '#2e7d32', count: 9 },
  { type: 'rock', color: '#78909c', count: 7 },
  { type: 'berry', color: '#c62828', count: 7 },
];
const nodes = [];
for (const spec of NODE_TYPES) {
  for (let i = 0; i < spec.count; i++) spawnNode(spec);
}
function spawnNode(spec) {
  nodes.push({
    type: spec.type, color: spec.color,
    x: between(60, VIEW_W - 60), y: between(80, VIEW_H - 60),
    r: 16, hp: 3,
  });
}

function flash(text) { world.notice = text; world.noticeLeft = 180; }
function closestNode() {
  let best = null, bestD = Infinity;
  for (const node of nodes) {
    const d = gap(hero, node);
    if (d < bestD) { bestD = d; best = node; }
  }
  return bestD < GATHER_RANGE ? best : null;
}
function collect() {
  if (world.finished) return;
  const node = closestNode();
  if (!node) { flash('Move close to a tree, rock or berry bush, then press E.'); return; }
  node.hp--;
  world.gathered++;
  if (node.type === 'tree') { world.wood++; flash('+1 wood'); }
  if (node.type === 'rock') { world.stone++; flash('+1 stone'); }
  if (node.type === 'berry') { world.berries++; flash('+1 berry — press F to eat'); }
  if (node.hp <= 0) {
    nodes.splice(nodes.indexOf(node), 1);
    spawnNode({ type: node.type, color: node.color });
  }
}
function craft(what) {
  if (world.finished) return;
  if (what === 'fire') {
    if (world.wood < FIRE_WOOD || world.stone < FIRE_STONE) {
      flash('Campfire needs 5 wood + 3 stone.');
      return;
    }
    world.wood -= FIRE_WOOD;
    world.stone -= FIRE_STONE;
    world.fires.push({ x: hero.x + 30, y: hero.y + 20 });
    world.firesBuilt++;
    world.built++;
    flash('Campfire built! Wolves fear the fire.');
  } else {
    if (world.wood < SHELTER_WOOD) { flash('Shelter needs 8 wood.'); return; }
    world.wood -= SHELTER_WOOD;
    world.shelters.push({ x: hero.x, y: hero.y + 30 });
    world.built++;
    flash('Shelter built! Rest here to heal slowly.');
  }
}
function handleKey(key) {
  if (key === 'e') collect();
  if (key === 'f') {
    if (world.berries > 0) {
      world.berries--;
      world.hunger = Math.min(100, world.hunger + 25);
      flash('Ate a berry. Hunger +25.');
    } else flash('No berries. Gather red bushes.');
  }
  if (key === 'b') craft('fire');
  if (key === 'n') craft('shelter');
  if ((key === 'r' || key === 'enter') && world.finished) location.reload();
}
function isNight() { return world.clock > 0.55 && world.clock < 0.95; }
function spawnWolf() {
  const edge = Math.random() < 0.5 ? 0 : VIEW_W;
  world.wolves.push({ x: edge, y: between(80, VIEW_H - 40), r: 13, speed: between(1.4, 1.9), hp: 2 });
}
function nearFire() { return world.fires.some((f) => gap(hero, f) < 110); }
function nearShelter() { return world.shelters.some((s) => gap(hero, s) < 80); }
// Move every wolf toward the survivor (or away from the fire when scared),
// then resolve any touch: a wolf at the fire loses heart, otherwise it bites.
function updateWolves() {
  const fire = nearFire();
  for (let i = world.wolves.length - 1; i >= 0; i--) {
    const wolf = world.wolves[i];
    const d = gap(wolf, hero);
    const scared = fire && d < 130;
    const step = scared ? -wolf.speed : wolf.speed;
    if (d > 1) {
      wolf.x += ((hero.x - wolf.x) / d) * step;
      wolf.y += ((hero.y - wolf.y) / d) * step;
    }
    if (d >= hero.r + wolf.r) continue;
    if (fire) {
      wolf.hp -= 1;
      if (wolf.hp <= 0) world.wolves.splice(i, 1);
      flash('The wolf fled the fire!');
    } else {
      world.health -= 0.4;
      if (Math.random() < 0.02) world.wolves.splice(i, 1);
    }
  }
}

function tick() {
  if (world.finished) return;
  const left = pressed['a'] || pressed['arrowleft'];
  const right = pressed['d'] || pressed['arrowright'];
  const up = pressed['w'] || pressed['arrowup'];
  const down = pressed['s'] || pressed['arrowdown'];
  const dx = (right ? 1 : 0) - (left ? 1 : 0);
  const dy = (down ? 1 : 0) - (up ? 1 : 0);
  if (dx || dy) {
    const len = Math.hypot(dx, dy);
    hero.x = Math.max(20, Math.min(VIEW_W - 20, hero.x + (dx / len) * hero.speed));
    hero.y = Math.max(50, Math.min(VIEW_H - 20, hero.y + (dy / len) * hero.speed));
    if (dx !== 0) hero.facing = Math.sign(dx);
  }

  // The day turns over, and surviving the third day wins the game.
  world.clock += 1 / (FPS * DAY_LENGTH_S);
  if (world.clock >= 1) {
    world.clock = 0;
    world.day++;
    if (world.day > DAYS_TO_WIN) { world.finished = true; world.won = true; return; }
    flash('Day ' + world.day + ' — the isle wakes.');
  }

  world.hunger = Math.max(0, world.hunger - 0.012);
  if (world.hunger <= 0) world.health = Math.max(0, world.health - 0.05);
  if (nearShelter() && !isNight()) world.health = Math.min(100, world.health + 0.03);

  if (isNight() && Math.random() < WOLF_SPAWN_CHANCE && world.wolves.length < 3) spawnWolf();
  updateWolves();
  if (world.health <= 0) { world.finished = true; world.won = false; }
  if (world.noticeLeft > 0) world.noticeLeft--;
  refreshHud();
}
function phaseName() {
  if (world.clock < 0.25) return 'Morning';
  if (world.clock < 0.55) return 'Afternoon';
  if (world.clock < 0.8) return 'Night';
  return 'Late night';
}
function refreshHud() {
  const setText = (id, text) => { document.getElementById(id).textContent = text; };
  setText('hud-health', `❤ ${Math.round(world.health)}`);
  setText('hud-hunger', `🍗 ${Math.round(world.hunger)}`);
  setText('hud-time', `${isNight() ? '🌙' : '☀'} Day ${world.day} — ${phaseName()}`);
  setText('hud-inv', `🪵 ${world.wood}  🪨 ${world.stone}  🍓 ${world.berries}  🔥 ${world.firesBuilt}`);
}

// --- drawing helpers ---------------------------------------------------------
function blob(x, y, rx, ry, color) {
  pen.fillStyle = color;
  pen.beginPath();
  pen.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  pen.fill();
}
function shadow(x, y, rx) {
  pen.fillStyle = 'rgba(0,0,0,0.22)';
  pen.beginPath();
  pen.ellipse(x, y + 14, rx, rx * 0.32, 0, 0, Math.PI * 2);
  pen.fill();
}
function drawShelter(s) {
  shadow(s.x, s.y + 14, 30);
  // Tent poles and canvas.
  pen.strokeStyle = '#4e342e';
  pen.lineWidth = 4;
  pen.beginPath();
  pen.moveTo(s.x - 30, s.y + 12); pen.lineTo(s.x, s.y - 40); pen.lineTo(s.x + 30, s.y + 12);
  pen.stroke();
  pen.fillStyle = '#a1887f';
  pen.beginPath();
  pen.moveTo(s.x - 32, s.y + 12);
  pen.lineTo(s.x, s.y - 40);
  pen.lineTo(s.x + 32, s.y + 12);
  pen.closePath();
  pen.fill();
  pen.fillStyle = '#8d6e63';
  pen.beginPath();
  pen.moveTo(s.x - 20, s.y + 12);
  pen.lineTo(s.x, s.y - 22);
  pen.lineTo(s.x + 20, s.y + 12);
  pen.closePath();
  pen.fill();
  // Warm doorway glow.
  pen.fillStyle = '#ffca28';
  pen.beginPath();
  pen.moveTo(s.x - 7, s.y + 12);
  pen.lineTo(s.x, s.y - 6);
  pen.lineTo(s.x + 7, s.y + 12);
  pen.closePath();
  pen.fill();
}
function drawFire(f) {
  const flick = Math.sin(frame * 0.25 + f.x) * 2;
  // Warm light pool on the grass.
  const glow = pen.createRadialGradient(f.x, f.y, 4, f.x, f.y, 90);
  glow.addColorStop(0, 'rgba(255,170,40,0.45)');
  glow.addColorStop(1, 'rgba(255,170,40,0)');
  pen.fillStyle = glow;
  pen.beginPath();
  pen.arc(f.x, f.y, 90, 0, Math.PI * 2);
  pen.fill();
  shadow(f.x, f.y + 6, 16);
  // Stone ring.
  pen.fillStyle = '#78909c';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    pen.beginPath();
    pen.arc(f.x + Math.cos(a) * 15, f.y + Math.sin(a) * 7, 4.5, 0, Math.PI * 2);
    pen.fill();
  }
  // Crossed logs.
  pen.strokeStyle = '#5d4037';
  pen.lineWidth = 5;
  pen.lineCap = 'round';
  pen.beginPath();
  pen.moveTo(f.x - 10, f.y + 4); pen.lineTo(f.x + 10, f.y - 4);
  pen.moveTo(f.x + 10, f.y + 4); pen.lineTo(f.x - 10, f.y - 4);
  pen.stroke();
  // Layered flames, flickering.
  pen.fillStyle = '#ff6d00';
  pen.beginPath();
  pen.moveTo(f.x, f.y - 30 - flick);
  pen.quadraticCurveTo(f.x + 13, f.y - 8, f.x + 4, f.y + 4);
  pen.quadraticCurveTo(f.x - 2, f.y - 2, f.x - 9, f.y + 4);
  pen.quadraticCurveTo(f.x - 13, f.y - 10, f.x, f.y - 30 - flick);
  pen.fill();
  pen.fillStyle = '#ffca28';
  pen.beginPath();
  pen.moveTo(f.x, f.y - 20 - flick);
  pen.quadraticCurveTo(f.x + 8, f.y - 6, f.x, f.y + 4);
  pen.quadraticCurveTo(f.x - 8, f.y - 6, f.x, f.y - 20 - flick);
  pen.fill();
  pen.fillStyle = '#fff59d';
  pen.beginPath();
  pen.arc(f.x, f.y - 2, 4, 0, Math.PI * 2);
  pen.fill();
  // Rising embers.
  pen.fillStyle = 'rgba(255,180,60,0.9)';
  for (let i = 0; i < 3; i++) {
    const ey = f.y - 34 - ((frame * 0.6 + i * 17) % 30);
    pen.beginPath();
    pen.arc(f.x - 6 + i * 6, ey, 1.8, 0, Math.PI * 2);
    pen.fill();
  }
}
function drawTree(node) {
  shadow(node.x, node.y + 14, 18);
  pen.fillStyle = '#6d4c41';
  pen.fillRect(node.x - 4, node.y - 2, 8, 20);
  pen.fillStyle = '#4e342e';
  pen.fillRect(node.x + 2, node.y - 2, 3, 20);
  // Layered canopy with a sunlit top.
  blob(node.x, node.y - 14, 20, 17, '#1b5e20');
  blob(node.x - 11, node.y - 4, 13, 11, '#2e7d32');
  blob(node.x + 11, node.y - 4, 13, 11, '#2e7d32');
  blob(node.x - 6, node.y - 22, 10, 8, '#66bb6a');
}
function drawRock(node) {
  shadow(node.x, node.y + 10, 15);
  pen.fillStyle = '#607d8b';
  pen.beginPath();
  pen.moveTo(node.x - 16, node.y + 8);
  pen.lineTo(node.x - 10, node.y - 10);
  pen.lineTo(node.x + 6, node.y - 14);
  pen.lineTo(node.x + 16, node.y + 2);
  pen.lineTo(node.x + 8, node.y + 10);
  pen.closePath();
  pen.fill();
  pen.fillStyle = '#b0bec5';
  pen.beginPath();
  pen.moveTo(node.x - 10, node.y - 10);
  pen.lineTo(node.x + 6, node.y - 14);
  pen.lineTo(node.x + 2, node.y - 2);
  pen.lineTo(node.x - 8, node.y - 2);
  pen.closePath();
  pen.fill();
}
function drawBerryBush(node) {
  shadow(node.x, node.y + 10, 16);
  blob(node.x, node.y - 4, 18, 14, '#1b5e20');
  blob(node.x - 10, node.y + 2, 11, 9, '#2e7d32');
  blob(node.x + 10, node.y + 2, 11, 9, '#388e3c');
  // Glossy red berries.
  pen.fillStyle = node.color;
  for (let i = 0; i < 5; i++) {
    pen.beginPath();
    pen.arc(node.x - 11 + i * 5.5, node.y - 8 + (i % 2) * 9, 3.6, 0, Math.PI * 2);
    pen.fill();
  }
  pen.fillStyle = 'rgba(255,255,255,0.65)';
  pen.beginPath();
  pen.arc(node.x - 9, node.y - 9, 1.2, 0, Math.PI * 2);
  pen.arc(node.x + 2, node.y + 1, 1.2, 0, Math.PI * 2);
  pen.fill();
}
function drawNode(node) {
  if (node.type === 'tree') drawTree(node);
  else if (node.type === 'rock') drawRock(node);
  else drawBerryBush(node);
}
function drawWolf(wolf) {
  const dir = wolf.x < hero.x ? 1 : -1;
  shadow(wolf.x, wolf.y + 10, 16);
  // Tail, body, head, ears, snout, legs.
  pen.strokeStyle = '#37474f';
  pen.lineWidth = 5;
  pen.lineCap = 'round';
  pen.beginPath();
  pen.moveTo(wolf.x - dir * 16, wolf.y - 2);
  pen.quadraticCurveTo(wolf.x - dir * 26, wolf.y - 8, wolf.x - dir * 24, wolf.y - 14);
  pen.stroke();
  blob(wolf.x, wolf.y, 18, 10, '#455a64');
  blob(wolf.x + dir * 15, wolf.y - 6, 9, 8, '#546e7a');
  pen.fillStyle = '#546e7a';
  pen.beginPath();
  pen.moveTo(wolf.x + dir * 10, wolf.y - 12);
  pen.lineTo(wolf.x + dir * 13, wolf.y - 19);
  pen.lineTo(wolf.x + dir * 16, wolf.y - 11);
  pen.closePath();
  pen.fill();
  blob(wolf.x + dir * 22, wolf.y - 4, 5, 4, '#37474f');
  // Glowing eyes.
  pen.fillStyle = '#ff1744';
  pen.beginPath();
  pen.arc(wolf.x + dir * 16, wolf.y - 8, 2.2, 0, Math.PI * 2);
  pen.fill();
  pen.strokeStyle = '#37474f';
  pen.lineWidth = 3;
  pen.beginPath();
  pen.moveTo(wolf.x - 8, wolf.y + 8); pen.lineTo(wolf.x - 8, wolf.y + 13);
  pen.moveTo(wolf.x + 8, wolf.y + 8); pen.lineTo(wolf.x + 8, wolf.y + 13);
  pen.stroke();
}
function drawHero() {
  shadow(hero.x, hero.y + 12, 14);
  // Explorer with a hat and backpack, facing the way he walks.
  pen.fillStyle = '#8d6e63';
  pen.beginPath();
  pen.arc(hero.x - hero.facing * 10, hero.y + 2, 7, 0, Math.PI * 2);
  pen.fill();
  pen.fillStyle = '#ff7043';
  pen.beginPath();
  pen.arc(hero.x, hero.y, hero.r, 0, Math.PI * 2);
  pen.fill();
  pen.fillStyle = '#ffccbc';
  pen.beginPath();
  pen.arc(hero.x + hero.facing * 4, hero.y - 4, 8, 0, Math.PI * 2);
  pen.fill();
  // Hat brim + crown.
  pen.fillStyle = '#6d4c41';
  pen.beginPath();
  pen.ellipse(hero.x + hero.facing * 4, hero.y - 10, 12, 4, 0, 0, Math.PI * 2);
  pen.fill();
  pen.beginPath();
  pen.arc(hero.x + hero.facing * 4, hero.y - 12, 7, Math.PI, 0);
  pen.fill();
  // Eye and smile.
  pen.fillStyle = '#3e2723';
  pen.beginPath();
  pen.arc(hero.x + hero.facing * 8, hero.y - 5, 1.8, 0, Math.PI * 2);
  pen.fill();
  pen.strokeStyle = '#3e2723';
  pen.lineWidth = 1.5;
  pen.beginPath();
  pen.arc(hero.x + hero.facing * 5, hero.y + 1, 3, 0.2, Math.PI - 0.6);
  pen.stroke();
  pen.fillStyle = '#fff';
  pen.font = 'bold 12px sans-serif';
  pen.textAlign = 'center';
  pen.fillText('you', hero.x, hero.y + 28);
  pen.textAlign = 'left';
}
function paint() {
  frame++;
  const night = isNight();
  const c = world.clock;
  // Sky gradient: dawn gold, day blue, dusk orange, night deep blue.
  const sky = pen.createLinearGradient(0, 0, 0, VIEW_H);
  if (night) { sky.addColorStop(0, '#0b1026'); sky.addColorStop(1, '#1b2a4a'); }
  else if (c < 0.25) { sky.addColorStop(0, '#ffe082'); sky.addColorStop(1, '#ffcc80'); }
  else if (c < 0.55) { sky.addColorStop(0, '#4fc3f7'); sky.addColorStop(1, '#b3e5fc'); }
  else { sky.addColorStop(0, '#ff8a65'); sky.addColorStop(1, '#ffccbc'); }
  pen.fillStyle = sky;
  pen.fillRect(0, 0, VIEW_W, VIEW_H);
  // Stars at night, drifting clouds by day.
  if (night) {
    pen.fillStyle = '#fff';
    for (let i = 0; i < 40; i++) {
      const sx = (i * 173) % VIEW_W, sy = (i * 97) % 150;
      pen.globalAlpha = 0.4 + ((i * 7) % 10) / 16;
      pen.fillRect(sx, sy, 2, 2);
    }
    pen.globalAlpha = 1;
  } else {
    pen.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 4; i++) {
      const cx = ((i * 260 + frame * 0.15) % (VIEW_W + 200)) - 100;
      const cy = 30 + i * 22;
      blob(cx, cy, 34, 12, 'rgba(255,255,255,0.75)');
      blob(cx + 22, cy + 4, 24, 10, 'rgba(255,255,255,0.75)');
    }
  }
  // Grassy ground with a soft horizon and texture.
  const ground = pen.createLinearGradient(0, 60, 0, VIEW_H);
  if (night) { ground.addColorStop(0, '#1c3a26'); ground.addColorStop(1, '#12261a'); }
  else { ground.addColorStop(0, '#8fd45f'); ground.addColorStop(1, '#5da83c'); }
  pen.fillStyle = ground;
  pen.fillRect(0, 60, VIEW_W, VIEW_H - 60);
  pen.fillStyle = night ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.14)';
  for (let i = 0; i < 14; i++) {
    pen.beginPath();
    pen.ellipse((i * 83 + 20) % VIEW_W, 100 + (i * 53) % 380, 55, 15, 0, 0, Math.PI * 2);
    pen.fill();
  }
  // Grass tufts and tiny flowers.
  pen.strokeStyle = night ? '#2e7d32' : '#43a047';
  pen.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const gx = (i * 137) % VIEW_W, gy = 90 + (i * 61) % 420;
    pen.beginPath();
    pen.moveTo(gx, gy); pen.lineTo(gx - 3, gy - 7);
    pen.moveTo(gx + 3, gy); pen.lineTo(gx + 5, gy - 6);
    pen.stroke();
  }
  pen.fillStyle = '#f48fb1';
  for (let i = 0; i < 8; i++) {
    pen.beginPath();
    pen.arc((i * 211 + 40) % VIEW_W, 110 + (i * 47) % 380, 2.5, 0, Math.PI * 2);
    pen.fill();
  }
  // Sun by day (with rays), moon by night (with craters and glow).
  if (night) {
    const mg = pen.createRadialGradient(860, 70, 10, 860, 70, 60);
    mg.addColorStop(0, 'rgba(244,241,222,0.5)');
    mg.addColorStop(1, 'rgba(244,241,222,0)');
    pen.fillStyle = mg;
    pen.beginPath(); pen.arc(860, 70, 60, 0, Math.PI * 2); pen.fill();
    pen.fillStyle = '#f4f1de';
    pen.beginPath(); pen.arc(860, 70, 26, 0, Math.PI * 2); pen.fill();
    pen.fillStyle = '#d8d3b8';
    pen.beginPath(); pen.arc(852, 64, 5, 0, Math.PI * 2); pen.arc(868, 76, 4, 0, Math.PI * 2); pen.fill();
  } else {
    pen.strokeStyle = 'rgba(255,213,79,0.8)';
    pen.lineWidth = 4;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + frame * 0.002;
      pen.beginPath();
      pen.moveTo(860 + Math.cos(a) * 32, 70 + Math.sin(a) * 32);
      pen.lineTo(860 + Math.cos(a) * 42, 70 + Math.sin(a) * 42);
      pen.stroke();
    }
    pen.fillStyle = '#ffd54f';
    pen.beginPath(); pen.arc(860, 70, 26, 0, Math.PI * 2); pen.fill();
    pen.fillStyle = '#ffecb3';
    pen.beginPath(); pen.arc(860, 70, 18, 0, Math.PI * 2); pen.fill();
  }
  for (const s of world.shelters) drawShelter(s);
  for (const f of world.fires) drawFire(f);
  for (const node of nodes) drawNode(node);
  for (const wolf of world.wolves) drawWolf(wolf);
  // The survivor.
  drawHero();
  if (night) {
    pen.fillStyle = 'rgba(5,10,30,0.28)';
    pen.fillRect(0, 0, VIEW_W, VIEW_H);
    // Firelight pools cut through the dark.
    pen.globalCompositeOperation = 'lighter';
    for (const f of world.fires) {
      const g = pen.createRadialGradient(f.x, f.y, 6, f.x, f.y, 110);
      g.addColorStop(0, 'rgba(255,170,50,0.35)');
      g.addColorStop(1, 'rgba(255,170,50,0)');
      pen.fillStyle = g;
      pen.beginPath(); pen.arc(f.x, f.y, 110, 0, Math.PI * 2); pen.fill();
    }
    pen.globalCompositeOperation = 'source-over';
  }
  // Soft vignette so the scene reads like a game cover.
  const vig = pen.createRadialGradient(480, 270, 240, 480, 270, 620);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.28)');
  pen.fillStyle = vig;
  pen.fillRect(0, 0, VIEW_W, VIEW_H);
  if (world.noticeLeft > 0) {
    pen.fillStyle = 'rgba(0,0,0,0.65)';
    pen.beginPath();
    pen.roundRect(180, 498, 600, 28, 14);
    pen.fill();
    pen.fillStyle = '#fff';
    pen.font = '15px sans-serif';
    pen.textAlign = 'center';
    pen.fillText(world.notice, 480, 517);
    pen.textAlign = 'left';
  }
  if (world.finished) {
    pen.fillStyle = 'rgba(0,0,0,0.7)';
    pen.fillRect(0, 0, VIEW_W, VIEW_H);
    pen.fillStyle = '#fff';
    pen.font = 'bold 36px sans-serif';
    pen.textAlign = 'center';
    pen.fillText(world.won ? 'You survived Ember Isle!' : 'You did not survive…', VIEW_W / 2, VIEW_H / 2 - 20);
    pen.font = '18px sans-serif';
    pen.fillText(`Gathered: ${world.gathered}  •  Built: ${world.built}  •  Days: ${world.day - 1}`, VIEW_W / 2, VIEW_H / 2 + 16);
    pen.fillText('Press R to play again', VIEW_W / 2, VIEW_H / 2 + 48);
    pen.textAlign = 'left';
    document.getElementById('overlay').textContent = world.won ? 'WIN' : 'GAME OVER';
  }
}
function loop() { tick(); paint(); requestAnimationFrame(loop); }
loop();

