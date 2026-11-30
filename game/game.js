// Ember Isle — survive three days on a wild isle.
// A tiny canvas survival game with no assets: gather wood, stone and berries,
// build a campfire and a shelter, eat to stay fed, and keep the wolves away.
// Controls: WASD or arrows to move, E gather, F eat a berry, B build campfire,
// N build shelter, R restart after the game ends.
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

function drawShelter(s) {
  pen.fillStyle = '#8d6e63';
  pen.fillRect(s.x - 28, s.y - 18, 56, 30);
  pen.fillStyle = '#5d4037';
  pen.beginPath();
  pen.moveTo(s.x - 32, s.y - 18);
  pen.lineTo(s.x, s.y - 42);
  pen.lineTo(s.x + 32, s.y - 18);
  pen.closePath();
  pen.fill();
}
function drawFire(f) {
  pen.fillStyle = '#616161';
  pen.beginPath();
  pen.arc(f.x, f.y, 14, 0, Math.PI * 2);
  pen.fill();
  pen.fillStyle = '#ff9800';
  pen.beginPath();
  pen.moveTo(f.x, f.y - 26);
  pen.quadraticCurveTo(f.x + 12, f.y - 6, f.x, f.y + 4);
  pen.quadraticCurveTo(f.x - 12, f.y - 6, f.x, f.y - 26);
  pen.closePath();
  pen.fill();
  pen.fillStyle = '#ffeb3b';
  pen.beginPath();
  pen.arc(f.x, f.y - 4, 6, 0, Math.PI * 2);
  pen.fill();
}
function drawTree(node) {
  pen.fillStyle = '#6d4c41';
  pen.fillRect(node.x - 4, node.y, 8, 18);
  pen.fillStyle = node.color;
  pen.beginPath();
  pen.arc(node.x, node.y - 8, 18, 0, Math.PI * 2);
  pen.fill();
}
function drawRock(node) {
  pen.fillStyle = node.color;
  pen.beginPath();
  pen.arc(node.x, node.y, node.r, 0, Math.PI * 2);
  pen.fill();
}
function drawBerryBush(node) {
  pen.fillStyle = '#2e7d32';
  pen.beginPath();
  pen.arc(node.x, node.y, 16, 0, Math.PI * 2);
  pen.fill();
  pen.fillStyle = node.color;
  for (let i = 0; i < 4; i++) {
    pen.beginPath();
    pen.arc(node.x - 8 + i * 5, node.y - 4 + (i % 2) * 8, 3.5, 0, Math.PI * 2);
    pen.fill();
  }
}
function drawNode(node) {
  if (node.type === 'tree') drawTree(node);
  else if (node.type === 'rock') drawRock(node);
  else drawBerryBush(node);
}
function drawWolf(wolf) {
  pen.fillStyle = '#37474f';
  pen.beginPath();
  pen.ellipse(wolf.x, wolf.y, 18, 11, 0, 0, Math.PI * 2);
  pen.fill();
  pen.fillStyle = '#ff5252';
  pen.beginPath();
  pen.arc(wolf.x + 10, wolf.y - 3, 2.5, 0, Math.PI * 2);
  pen.fill();
}
function drawHero() {
  pen.fillStyle = '#ffca28';
  pen.beginPath();
  pen.arc(hero.x, hero.y, hero.r, 0, Math.PI * 2);
  pen.fill();
  pen.fillStyle = '#3e2723';
  pen.beginPath();
  pen.arc(hero.x + hero.facing * 5, hero.y - 3, 3, 0, Math.PI * 2);
  pen.fill();
  pen.fillStyle = '#fff';
  pen.font = '12px sans-serif';
  pen.fillText('you', hero.x - 10, hero.y + 26);
}
function paint() {
  const night = isNight();
  const sky = night ? '#0d1b2e' : world.clock < 0.25 ? '#ffe0a3' : world.clock < 0.55 ? '#aee2ff' : '#ff9e7d';
  pen.fillStyle = sky;
  pen.fillRect(0, 0, VIEW_W, VIEW_H);
  pen.fillStyle = night ? '#1d3a24' : '#7ec850';
  pen.fillRect(0, 60, VIEW_W, VIEW_H - 60);
  pen.fillStyle = night ? '#274d31' : '#8fd45f';
  for (let i = 0; i < 12; i++) {
    pen.beginPath();
    pen.ellipse((i * 83) % VIEW_W, 90 + (i * 37) % 380, 60, 18, 0, 0, Math.PI * 2);
    pen.fill();
  }
  // Sun by day, moon by night.
  pen.fillStyle = night ? '#f4f1de' : '#ffd54f';
  pen.beginPath();
  pen.arc(860, 70, 26, 0, Math.PI * 2);
  pen.fill();
  for (const s of world.shelters) drawShelter(s);
  for (const f of world.fires) drawFire(f);
  for (const node of nodes) drawNode(node);
  for (const wolf of world.wolves) drawWolf(wolf);
  // The survivor.
  drawHero();
  if (night) {
    pen.fillStyle = 'rgba(5,10,30,0.35)';
    pen.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  if (world.noticeLeft > 0) {
    pen.fillStyle = 'rgba(0,0,0,0.65)';
    pen.fillRect(180, 500, 600, 26);
    pen.fillStyle = '#fff';
    pen.font = '15px sans-serif';
    pen.textAlign = 'center';
    pen.fillText(world.notice, 480, 518);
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
