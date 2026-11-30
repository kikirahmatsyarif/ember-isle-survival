// Ember Isle — a complete survival game. Original art, names and sounds-free.
// WASD move, E gather, F eat, B build campfire, N build shelter. Survive 3 days.
const cv = document.getElementById('game'), ctx = cv.getContext('2d');
const W = 960, H = 540;
const keys = {};
addEventListener('keydown', e => { keys[e.key.toLowerCase()] = true; if (['arrowup','arrowdown','arrowleft','arrowright',' '].includes(e.key.toLowerCase())) e.preventDefault(); onKey(e.key.toLowerCase()); });
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
let mouse = {x: W/2, y: H/2};
cv.addEventListener('mousemove', e => { const r = cv.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; });
cv.addEventListener('click', () => gather());

function rnd(a, b) { return a + Math.random() * (b - a); }
function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

const state = {
  day: 1, t: 0, // t in [0,1) per day, 0=dawn
  health: 100, hunger: 100, wood: 0, stone: 0, berries: 2, fires: 0,
  shelters: [], firesList: [], wolves: [], gathered: 0, built: 0,
  over: false, won: false, msg: '', msgT: 0
};
const player = { x: W/2, y: H/2, r: 14, speed: 2.6, face: 1 };
const nodes = [];
const kinds = [
  { type: 'tree', color: '#2e7d32', n: 9, label: 'wood' },
  { type: 'rock', color: '#78909c', n: 7, label: 'stone' },
  { type: 'berry', color: '#c62828', n: 7, label: 'berries' },
];
for (const k of kinds) for (let i = 0; i < k.n; i++)
  nodes.push({ type: k.type, color: k.color, label: k.label, x: rnd(60, W-60), y: rnd(80, H-60), r: 16, hp: 3 });

function say(m) { state.msg = m; state.msgT = 180; }
function nearestNode() {
  let best = null, bd = 1e9;
  for (const n of nodes) { const d = dist(player, n); if (d < bd) { bd = d; best = n; } }
  return bd < 55 ? best : null;
}
function gather() {
  if (state.over) return;
  const n = nearestNode(); if (!n) { say('Move close to a tree, rock or berry bush, then press E.'); return; }
  n.hp--; state.gathered++;
  if (n.type === 'tree') { state.wood++; say('+1 wood'); }
  if (n.type === 'rock') { state.stone++; say('+1 stone'); }
  if (n.type === 'berry') { state.berries++; say('+1 berry — press F to eat'); }
  if (n.hp <= 0) { nodes.splice(nodes.indexOf(n), 1); nodes.push({ type: n.type, color: n.color, label: n.label, x: rnd(60, W-60), y: rnd(80, H-60), r: 16, hp: 3 }); }
}
function build(kind) {
  if (state.over) return;
  if (kind === 'fire') {
    if (state.wood < 5 || state.stone < 3) { say('Campfire needs 5 wood + 3 stone.'); return; }
    state.wood -= 5; state.stone -= 3; state.firesList.push({ x: player.x + 30, y: player.y + 20 }); state.fires++; state.built++; say('Campfire built! Wolves fear the fire.');
  } else {
    if (state.wood < 8) { say('Shelter needs 8 wood.'); return; }
    state.wood -= 8; state.shelters.push({ x: player.x, y: player.y + 30 }); state.built++; say('Shelter built! Rest here to heal slowly.');
  }
}
function onKey(k) {
  if (k === 'e') gather();
  if (k === 'f') { if (state.berries > 0) { state.berries--; state.hunger = Math.min(100, state.hunger + 25); say('Ate a berry. Hunger +25.'); } else say('No berries. Gather red bushes.'); }
  if (k === 'b') build('fire');
  if (k === 'n') build('shelter');
  if ((k === 'r' || k === 'enter') && state.over) location.reload();
}
function isNight() { return state.t > 0.55 && state.t < 0.95; }
function spawnWolf() {
  const edge = Math.random() < 0.5 ? 0 : W;
  state.wolves.push({ x: edge, y: rnd(80, H-40), r: 13, speed: rnd(1.4, 1.9), hp: 2 });
}
function update() {
  if (state.over) return;
  let dx = (keys['d'] || keys['arrowright'] ? 1 : 0) - (keys['a'] || keys['arrowleft'] ? 1 : 0);
  let dy = (keys['s'] || keys['arrowdown'] ? 1 : 0) - (keys['w'] || keys['arrowup'] ? 1 : 0);
  if (dx || dy) { const l = Math.hypot(dx, dy); player.x = Math.max(20, Math.min(W-20, player.x + dx / l * player.speed)); player.y = Math.max(50, Math.min(H-20, player.y + dy / l * player.speed)); player.face = dx !== 0 ? Math.sign(dx) : player.face; }
  state.t += 1 / (60 * 45); // ~45s per day
  if (state.t >= 1) {
    state.t = 0; state.day++;
    if (state.day > 3) { state.over = true; state.won = true; return; }
    say('Day ' + state.day + ' — the isle wakes.');
  }
  state.hunger = Math.max(0, state.hunger - 0.012);
  if (state.hunger <= 0) state.health = Math.max(0, state.health - 0.05);
  const nearFire = state.firesList.some(f => dist(player, f) < 110);
  const nearShelter = state.shelters.some(s => dist(player, s) < 80);
  if (nearShelter && !isNight()) state.health = Math.min(100, state.health + 0.03);
  if (isNight() && Math.random() < 0.006 && state.wolves.length < 3) spawnWolf();
  for (const w of [...state.wolves]) {
    const scared = nearFire && dist(w, player) < 130;
    const d = dist(w, player);
    if (d > 1) { const s = scared ? -w.speed : w.speed; w.x += (player.x - w.x) / d * s; w.y += (player.y - w.y) / d * s; }
    if (d < player.r + w.r) {
      if (nearFire) { w.hp--; if (w.hp <= 0) state.wolves.splice(state.wolves.indexOf(w), 1); say('The wolf fled the fire!'); }
      else { state.health -= 0.4; if (Math.random() < 0.02) state.wolves.splice(state.wolves.indexOf(w), 1); }
    }
  }
  if (state.health <= 0) { state.over = true; state.won = false; }
  if (state.msgT > 0) state.msgT--;
  document.getElementById('hud-health').textContent = '❤ ' + Math.round(state.health);
  document.getElementById('hud-hunger').textContent = '🍗 ' + Math.round(state.hunger);
  const phase = state.t < 0.25 ? 'Morning' : state.t < 0.55 ? 'Afternoon' : state.t < 0.8 ? 'Night' : 'Late night';
  document.getElementById('hud-time').textContent = (isNight() ? '🌙' : '☀') + ' Day ' + state.day + ' — ' + phase;
  document.getElementById('hud-inv').textContent = '🪵 ' + state.wood + '  🪨 ' + state.stone + '  🍓 ' + state.berries + '  🔥 ' + state.fires;
}
function draw() {
  const night = isNight();
  const sky = night ? '#0d1b2e' : state.t < 0.25 ? '#ffe0a3' : state.t < 0.55 ? '#aee2ff' : '#ff9e7d';
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  // ground
  ctx.fillStyle = night ? '#1d3a24' : '#7ec850'; ctx.fillRect(0, 60, W, H-60);
  ctx.fillStyle = night ? '#274d31' : '#8fd45f';
  for (let i = 0; i < 12; i++) { ctx.beginPath(); ctx.ellipse((i*83)%W, 90 + (i*37)%380, 60, 18, 0, 0, 7); ctx.fill(); }
  // sun / moon
  ctx.fillStyle = night ? '#f4f1de' : '#ffd54f'; ctx.beginPath(); ctx.arc(860, 70, 26, 0, 7); ctx.fill();
  for (const s of state.shelters) { ctx.fillStyle = '#8d6e63'; ctx.fillRect(s.x-28, s.y-18, 56, 30); ctx.fillStyle = '#5d4037'; ctx.beginPath(); ctx.moveTo(s.x-32, s.y-18); ctx.lineTo(s.x, s.y-42); ctx.lineTo(s.x+32, s.y-18); ctx.fill(); }
  for (const f of state.firesList) {
    ctx.fillStyle = '#616161'; ctx.beginPath(); ctx.arc(f.x, f.y, 14, 0, 7); ctx.fill();
    ctx.fillStyle = '#ff9800'; ctx.beginPath(); ctx.moveTo(f.x, f.y-26); ctx.quadraticCurveTo(f.x+12, f.y-6, f.x, f.y+4); ctx.quadraticCurveTo(f.x-12, f.y-6, f.x, f.y-26); ctx.fill();
    ctx.fillStyle = '#ffeb3b'; ctx.beginPath(); ctx.arc(f.x, f.y-4, 6, 0, 7); ctx.fill();
  }
  for (const n of nodes) {
    if (n.type === 'tree') { ctx.fillStyle = '#6d4c41'; ctx.fillRect(n.x-4, n.y, 8, 18); ctx.fillStyle = n.color; ctx.beginPath(); ctx.arc(n.x, n.y-8, 18, 0, 7); ctx.fill(); }
    else if (n.type === 'rock') { ctx.fillStyle = n.color; ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, 7); ctx.fill(); }
    else { ctx.fillStyle = '#2e7d32'; ctx.beginPath(); ctx.arc(n.x, n.y, 16, 0, 7); ctx.fill(); ctx.fillStyle = n.color; for (let i=0;i<4;i++){ ctx.beginPath(); ctx.arc(n.x-8+i*5, n.y-4+(i%2)*8, 3.5, 0, 7); ctx.fill(); } }
  }
  for (const w of state.wolves) { ctx.fillStyle = '#37474f'; ctx.beginPath(); ctx.ellipse(w.x, w.y, 18, 11, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#ff5252'; ctx.beginPath(); ctx.arc(w.x+10, w.y-3, 2.5, 0, 7); ctx.fill(); }
  // player
  ctx.fillStyle = '#ffca28'; ctx.beginPath(); ctx.arc(player.x, player.y, player.r, 0, 7); ctx.fill();
  ctx.fillStyle = '#3e2723'; ctx.beginPath(); ctx.arc(player.x + player.face*5, player.y-3, 3, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = '12px sans-serif'; ctx.fillText('you', player.x-10, player.y+26);
  if (night) { ctx.fillStyle = 'rgba(5,10,30,0.35)'; ctx.fillRect(0, 0, W, H); }
  if (state.msgT > 0) { ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(180, 500, 600, 26); ctx.fillStyle = '#fff'; ctx.font = '15px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(state.msg, 480, 518); ctx.textAlign = 'left'; }
  if (state.over) {
    ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 36px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(state.won ? 'You survived Ember Isle!' : 'You did not survive…', W/2, H/2-20);
    ctx.font = '18px sans-serif';
    ctx.fillText('Gathered: ' + state.gathered + '  •  Built: ' + state.built + '  •  Days: ' + (state.day-1), W/2, H/2+16);
    ctx.fillText('Press R to play again', W/2, H/2+48); ctx.textAlign = 'left';
    document.getElementById('overlay').textContent = state.won ? 'WIN' : 'GAME OVER';
  }
}
function loop() { update(); draw(); requestAnimationFrame(loop); }
loop();
