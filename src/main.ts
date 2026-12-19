// Tower defense: Santa's army marches along a snowy road towards the village.
// Hold out for 60 seconds to win. Let too many of them through and the village falls.

type Vec = { x: number; y: number };

const W = 960;
const H = 600;
const PLAY_H = 540; // below this line is the toolbar
const GOAL_TIME = 60;
const START_LIVES = 12;
const START_GOLD = 150;
const INCOME = 3; // gold per second, on top of kill rewards
const PATH_CLEARANCE = 30; // towers must stand this far from the road
const TOWER_SPACING = 38;
const STAGE_2_AT = 12; // seconds: toy soldiers join the elves
const STAGE_3_AT = 35; // seconds: snow brutes join

// The road the army walks. The first point is off-screen, the last one is the village.
const PATH: Vec[] = [
  { x: -30, y: 110 },
  { x: 190, y: 110 },
  { x: 190, y: 300 },
  { x: 450, y: 300 },
  { x: 450, y: 90 },
  { x: 690, y: 90 },
  { x: 690, y: 440 },
  { x: 880, y: 440 },
  { x: 880, y: 300 },
];
const VILLAGE: Vec = PATH[PATH.length - 1]!;

const SEG_LEN: number[] = [];
let TOTAL = 0;
for (let i = 1; i < PATH.length; i++) {
  const a = PATH[i - 1]!;
  const b = PATH[i]!;
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  SEG_LEN.push(len);
  TOTAL += len;
}

const TOWER_KINDS = {
  snowball: { name: 'Snowball', key: '1', cost: 40, range: 120, cooldown: 0.55, damage: 16, splash: 0, slow: 0, color: '#9fd8ff' },
  candy: { name: 'Candy cannon', key: '2', cost: 75, range: 150, cooldown: 1.4, damage: 45, splash: 46, slow: 0, color: '#e74c3c' },
  icicle: { name: 'Icicle', key: '3', cost: 60, range: 95, cooldown: 0.9, damage: 9, splash: 0, slow: 1.6, color: '#7fe8ff' },
} as const;
type TowerKind = keyof typeof TOWER_KINDS;
const TOWER_ORDER: TowerKind[] = ['snowball', 'candy', 'icicle'];

const ENEMY_KINDS = {
  elf: { name: 'Elf', hp: 30, speed: 80, reward: 5, leak: 1, radius: 9, color: '#6fcf5a' },
  soldier: { name: 'Toy soldier', hp: 90, speed: 58, reward: 10, leak: 2, radius: 12, color: '#c0392b' },
  brute: { name: 'Snow brute', hp: 260, speed: 36, reward: 25, leak: 3, radius: 18, color: '#4a5a6a' },
} as const;
type EnemyKind = keyof typeof ENEMY_KINDS;

interface Enemy {
  id: number;
  kind: EnemyKind;
  hp: number;
  maxHp: number;
  d: number; // distance walked along the road
  slow: number; // seconds left of slow
  x: number;
  y: number;
}

interface Tower {
  kind: TowerKind;
  x: number;
  y: number;
  cooldown: number;
}

interface Flash {
  x: number;
  y: number;
  r: number;
  color: string;
  life: number;
  max: number;
}

interface Game {
  status: 'playing' | 'won' | 'lost';
  elapsed: number;
  lives: number;
  gold: number;
  kills: number;
  selected: TowerKind;
  enemies: Enemy[];
  towers: Tower[];
  flashes: Flash[];
  spawnTimer: number;
  nextId: number;
  mouse: Vec | null;
}

function newGame(selected: TowerKind = 'snowball'): Game {
  return {
    status: 'playing',
    elapsed: 0,
    lives: START_LIVES,
    gold: START_GOLD,
    kills: 0,
    selected,
    enemies: [],
    towers: [],
    flashes: [],
    spawnTimer: 0.5,
    nextId: 1,
    mouse: null,
  };
}

let game: Game = newGame();

// ---- geometry -------------------------------------------------------------

function posAt(dist: number): Vec {
  let rest = Math.max(0, dist);
  for (let i = 0; i < SEG_LEN.length; i++) {
    const len = SEG_LEN[i]!;
    if (rest <= len) {
      const a = PATH[i]!;
      const b = PATH[i + 1]!;
      const t = len === 0 ? 0 : rest / len;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
    rest -= len;
  }
  return PATH[PATH.length - 1]!;
}

function distToSegment(p: Vec, a: Vec, b: Vec): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

function distToPath(p: Vec): number {
  let best = Infinity;
  for (let i = 0; i < PATH.length - 1; i++) {
    best = Math.min(best, distToSegment(p, PATH[i]!, PATH[i + 1]!));
  }
  return best;
}

function canPlace(p: Vec): boolean {
  if (p.x < 24 || p.x > W - 24 || p.y < 24 || p.y > PLAY_H - 24) return false;
  if (p.x < 330 && p.y > PLAY_H - 140) return false; // under the HUD panel
  if (distToPath(p) < PATH_CLEARANCE) return false;
  if (Math.hypot(p.x - VILLAGE.x, p.y - VILLAGE.y) < 60) return false;
  return game.towers.every((t) => Math.hypot(p.x - t.x, p.y - t.y) >= TOWER_SPACING);
}

// ---- simulation -----------------------------------------------------------

function spawnEnemy(): void {
  const t = game.elapsed;
  const r = Math.random();
  let kind: EnemyKind = 'elf';
  if (t >= STAGE_3_AT && r < 0.18) kind = 'brute';
  else if (t >= STAGE_2_AT && r < 0.45) kind = 'soldier';
  const def = ENEMY_KINDS[kind];
  const start = PATH[0]!;
  game.enemies.push({ id: game.nextId++, kind, hp: def.hp, maxHp: def.hp, d: 0, slow: 0, x: start.x, y: start.y });
}

function flash(x: number, y: number, r: number, color: string): void {
  game.flashes.push({ x, y, r, color, life: 0.25, max: 0.25 });
}

function fire(tower: Tower, target: Enemy): void {
  const def = TOWER_KINDS[tower.kind];
  flash(target.x, target.y, def.splash || 10, def.color);
  for (const e of game.enemies) {
    const hit = def.splash > 0 ? Math.hypot(e.x - target.x, e.y - target.y) <= def.splash : e === target;
    if (!hit) continue;
    e.hp -= def.damage;
    if (def.slow > 0) e.slow = def.slow;
  }
}

function update(dt: number): void {
  if (game.status !== 'playing') return;
  game.elapsed += dt;
  game.gold += INCOME * dt;

  // Waves get denser over time.
  game.spawnTimer -= dt;
  if (game.spawnTimer <= 0) {
    spawnEnemy();
    game.spawnTimer = Math.max(0.5, 2.1 - game.elapsed / 40);
  }

  // Move the army along the road.
  for (const e of game.enemies) {
    const speed = ENEMY_KINDS[e.kind].speed * (e.slow > 0 ? 0.5 : 1);
    e.d += speed * dt;
    e.slow = Math.max(0, e.slow - dt);
    const p = posAt(e.d);
    e.x = p.x;
    e.y = p.y;
  }

  // Enemies that reach the village take lives away.
  for (const e of game.enemies) {
    if (e.d >= TOTAL) game.lives -= ENEMY_KINDS[e.kind].leak;
  }
  game.enemies = game.enemies.filter((e) => e.d < TOTAL);

  // Towers shoot at the enemy furthest along the road within range.
  for (const t of game.towers) {
    t.cooldown -= dt;
    if (t.cooldown > 0) continue;
    const def = TOWER_KINDS[t.kind];
    let target: Enemy | undefined;
    for (const e of game.enemies) {
      if (e.hp <= 0) continue;
      if (Math.hypot(e.x - t.x, e.y - t.y) > def.range) continue;
      if (!target || e.d > target.d) target = e;
    }
    if (!target) continue;
    t.cooldown = def.cooldown;
    fire(t, target);
  }

  // Collect kills.
  for (const e of game.enemies) {
    if (e.hp > 0) continue;
    game.gold += ENEMY_KINDS[e.kind].reward;
    game.kills++;
  }
  game.enemies = game.enemies.filter((e) => e.hp > 0);

  for (const f of game.flashes) f.life -= dt;
  game.flashes = game.flashes.filter((f) => f.life > 0);

  if (game.lives <= 0) {
    game.lives = 0;
    game.status = 'lost';
  } else if (game.elapsed >= GOAL_TIME) {
    game.elapsed = GOAL_TIME;
    game.status = 'won';
  }
}

// ---- input ----------------------------------------------------------------

function placeTower(p: Vec): void {
  const def = TOWER_KINDS[game.selected];
  if (game.gold < def.cost || !canPlace(p)) return;
  game.gold -= def.cost;
  game.towers.push({ kind: game.selected, x: p.x, y: p.y, cooldown: 0 });
}

function onPointer(p: Vec): void {
  if (game.status !== 'playing') {
    game = newGame(game.selected);
    return;
  }
  if (p.y >= PLAY_H) {
    const index = Math.floor(p.x / (W / TOWER_ORDER.length));
    const kind = TOWER_ORDER[index];
    if (kind) game.selected = kind;
    return;
  }
  placeTower(p);
}

// ---- drawing --------------------------------------------------------------

const canvas = document.createElement('canvas');
canvas.width = W;
canvas.height = H;
canvas.setAttribute('role', 'img');
canvas.setAttribute('aria-label', "Tower defense: hold out for 60 seconds against Santa's army");
canvas.style.cssText =
  'display:block;width:100%;max-width:880px;height:auto;margin:0 auto;border-radius:12px;box-shadow:0 12px 36px rgba(0,0,0,.4);cursor:pointer;touch-action:none';

const app = document.querySelector<HTMLElement>('#app');
if (app === null) throw new Error('Missing #app in index.html');
document.body.style.cssText = 'margin:0;min-height:100vh;background:#0f2536;font-family:system-ui,sans-serif';
app.style.cssText = 'padding:56px 12px 24px;box-sizing:border-box';
app.append(canvas);

const ctx = canvas.getContext('2d');
if (ctx === null) throw new Error('Canvas 2D is not available');

function toLogical(e: MouseEvent): Vec {
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) * W) / r.width, y: ((e.clientY - r.top) * H) / r.height };
}

canvas.addEventListener('pointermove', (e) => {
  game.mouse = toLogical(e);
});
canvas.addEventListener('pointerleave', () => {
  game.mouse = null;
});
canvas.addEventListener('click', (e) => onPointer(toLogical(e)));
window.addEventListener('keydown', (e) => {
  if (e.key === '1' || e.key === '2' || e.key === '3') {
    game.selected = TOWER_ORDER[Number(e.key) - 1]!;
  } else if ((e.key === 'r' || e.key === 'R') && game.status !== 'playing') {
    game = newGame(game.selected);
  }
});

// Deterministic snowflakes so the ground looks the same every time.
const FLAKES: Vec[] = Array.from({ length: 140 }, (_, i) => ({
  x: (Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1) * W,
  y: (Math.abs(Math.sin(i * 78.233) * 12345.679) % 1) * PLAY_H,
}));

function drawGround(): void {
  const g = ctx!.createLinearGradient(0, 0, 0, PLAY_H);
  g.addColorStop(0, '#eef7fc');
  g.addColorStop(1, '#bcd6e6');
  ctx!.fillStyle = g;
  ctx!.fillRect(0, 0, W, PLAY_H);
  ctx!.fillStyle = 'rgba(255,255,255,0.8)';
  for (const f of FLAKES) {
    ctx!.beginPath();
    ctx!.arc(f.x, f.y, 1.6, 0, Math.PI * 2);
    ctx!.fill();
  }
}

function drawPath(): void {
  const c = ctx!;
  const trace = () => {
    c.beginPath();
    c.moveTo(PATH[0]!.x, PATH[0]!.y);
    for (let i = 1; i < PATH.length; i++) c.lineTo(PATH[i]!.x, PATH[i]!.y);
  };
  c.lineCap = 'round';
  c.lineJoin = 'round';
  trace();
  c.strokeStyle = '#a8b7c2';
  c.lineWidth = 50;
  c.stroke();
  trace();
  c.strokeStyle = '#d8c6a6';
  c.lineWidth = 42;
  c.stroke();
}

function drawVillage(): void {
  const c = ctx!;
  const { x, y } = VILLAGE;
  // Two little houses and a tree, with the road ending between them.
  c.fillStyle = '#8b3a2b';
  c.fillRect(x - 10, y - 46, 46, 36);
  c.fillStyle = '#5a1f16';
  c.beginPath();
  c.moveTo(x - 16, y - 46);
  c.lineTo(x + 13, y - 74);
  c.lineTo(x + 42, y - 46);
  c.fill();
  c.fillStyle = '#2d5e3a';
  c.beginPath();
  c.moveTo(x - 40, y + 30);
  c.lineTo(x - 22, y - 2);
  c.lineTo(x - 4, y + 30);
  c.fill();
  c.fillStyle = '#ffe9a6';
  c.fillRect(x + 2, y - 34, 8, 8);
  c.fillRect(x + 20, y - 34, 8, 8);
  c.fillStyle = '#000';
  c.font = 'bold 13px system-ui, sans-serif';
  c.textAlign = 'center';
  c.fillText('Village', x, y + 52);
}

function drawTower(t: Tower): void {
  const c = ctx!;
  const def = TOWER_KINDS[t.kind];
  c.fillStyle = '#34495e';
  c.beginPath();
  c.arc(t.x, t.y, 17, 0, Math.PI * 2);
  c.fill();
  if (t.kind === 'icicle') {
    c.fillStyle = def.color;
    c.beginPath();
    c.moveTo(t.x, t.y - 12);
    c.lineTo(t.x + 9, t.y);
    c.lineTo(t.x, t.y + 12);
    c.lineTo(t.x - 9, t.y);
    c.fill();
  } else if (t.kind === 'candy') {
    c.fillStyle = def.color;
    c.beginPath();
    c.arc(t.x, t.y, 11, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#fff';
    c.beginPath();
    c.arc(t.x, t.y, 4, 0, Math.PI * 2);
    c.fill();
  } else {
    c.fillStyle = def.color;
    c.beginPath();
    c.arc(t.x, t.y, 11, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#fff';
    c.beginPath();
    c.arc(t.x - 3, t.y - 3, 3, 0, Math.PI * 2);
    c.fill();
  }
}

function drawRange(x: number, y: number, range: number, color: string): void {
  const c = ctx!;
  c.beginPath();
  c.arc(x, y, range, 0, Math.PI * 2);
  c.fillStyle = color;
  c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.25)';
  c.lineWidth = 1;
  c.stroke();
}

function drawEnemy(e: Enemy): void {
  const c = ctx!;
  const def = ENEMY_KINDS[e.kind];
  c.fillStyle = def.color;
  c.beginPath();
  c.arc(e.x, e.y, def.radius, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.5)';
  c.lineWidth = 2;
  c.stroke();
  if (e.kind === 'elf') {
    // Pointy hat.
    c.fillStyle = '#c0392b';
    c.beginPath();
    c.moveTo(e.x - 7, e.y - 6);
    c.lineTo(e.x, e.y - 22);
    c.lineTo(e.x + 7, e.y - 6);
    c.fill();
  } else if (e.kind === 'soldier') {
    // White belt.
    c.fillStyle = '#fff';
    c.fillRect(e.x - 10, e.y - 2, 20, 4);
  }
  if (e.hp < e.maxHp) {
    const w = def.radius * 2 + 6;
    const y = e.y - def.radius - 10;
    c.fillStyle = 'rgba(0,0,0,0.5)';
    c.fillRect(e.x - w / 2, y, w, 4);
    c.fillStyle = '#7dff7d';
    c.fillRect(e.x - w / 2, y, w * Math.max(0, e.hp / e.maxHp), 4);
  }
}

function drawFlash(f: Flash): void {
  const c = ctx!;
  const t = 1 - f.life / f.max;
  c.globalAlpha = 1 - t;
  c.strokeStyle = f.color;
  c.lineWidth = 3;
  c.beginPath();
  c.arc(f.x, f.y, f.r * (0.4 + 0.6 * t), 0, Math.PI * 2);
  c.stroke();
  c.globalAlpha = 1;
}

function drawToolbar(): void {
  const c = ctx!;
  const bw = W / TOWER_ORDER.length;
  c.fillStyle = '#16324a';
  c.fillRect(0, PLAY_H, W, H - PLAY_H);
  TOWER_ORDER.forEach((kind, i) => {
    const def = TOWER_KINDS[kind];
    const x = i * bw;
    const selected = game.selected === kind;
    c.fillStyle = selected ? '#2f6f8f' : '#1d4058';
    c.fillRect(x + 3, PLAY_H + 3, bw - 6, H - PLAY_H - 6);
    c.textAlign = 'left';
    c.fillStyle = '#fff';
    c.font = 'bold 16px system-ui, sans-serif';
    c.fillText(`[${def.key}] ${def.name}`, x + 14, PLAY_H + 26);
    c.font = '14px system-ui, sans-serif';
    c.fillStyle = game.gold >= def.cost ? '#ffe9a6' : '#9aa9b4';
    c.fillText(`${def.cost} gold`, x + 14, PLAY_H + 46);
  });
}

function drawHud(): void {
  const c = ctx!;
  // Drawn in the bottom-left corner: the panel's own coordinates start at (12, 12).
  c.save();
  c.translate(0, PLAY_H - 144);
  c.fillStyle = 'rgba(15,37,54,0.8)';
  c.beginPath();
  c.roundRect(12, 12, 310, 132, 10);
  c.fill();
  c.textAlign = 'left';
  c.fillStyle = '#fff';
  c.font = 'bold 16px system-ui, sans-serif';
  const sec = Math.floor(game.elapsed);
  const time = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  c.fillText(`Lives ${game.lives}`, 26, 38);
  c.fillText(`Gold ${Math.floor(game.gold)}`, 26, 62);
  c.fillText(`Kills ${game.kills}`, 140, 38);
  c.fillText(`Time ${time} / 1:00`, 140, 62);
  // Progress towards the 60 seconds.
  c.fillStyle = 'rgba(255,255,255,0.2)';
  c.fillRect(26, 74, 224, 8);
  c.fillStyle = '#7dff7d';
  c.fillRect(26, 74, 224 * Math.min(1, game.elapsed / GOAL_TIME), 8);
  // Difficulty rises in three stages (see README for the full schedule).
  const stage =
    game.elapsed < STAGE_2_AT
      ? 'Stage 1 of 3: elves only'
      : game.elapsed < STAGE_3_AT
        ? 'Stage 2 of 3: toy soldiers join'
        : 'Stage 3 of 3: snow brutes arrive';
  c.font = 'bold 14px system-ui, sans-serif';
  c.fillStyle = game.elapsed < STAGE_3_AT ? '#ffe9a6' : '#ff9f8a';
  c.fillText(stage, 26, 104);
  c.font = '13px system-ui, sans-serif';
  c.fillStyle = 'rgba(255,255,255,0.75)';
  if (game.towers.length === 0 && game.status === 'playing') {
    c.fillStyle = '#ffe9a6';
    c.fillText('Pick a tower, then click the snow to build.', 26, 124);
  } else {
    c.fillText(`Enemies on the field: ${game.enemies.length}`, 26, 124);
  }
  c.restore();
}

function drawGhost(): void {
  const c = ctx!;
  if (game.status !== 'playing' || game.mouse === null || game.mouse.y >= PLAY_H) return;
  const p = game.mouse;
  const def = TOWER_KINDS[game.selected];
  const ok = canPlace(p) && game.gold >= def.cost;
  drawRange(p.x, p.y, def.range, ok ? 'rgba(125,255,125,0.15)' : 'rgba(255,80,80,0.15)');
  c.globalAlpha = 0.6;
  drawTower({ kind: game.selected, x: p.x, y: p.y, cooldown: 0 });
  c.globalAlpha = 1;
}

function drawOverlay(): void {
  const c = ctx!;
  c.fillStyle = 'rgba(0,0,0,0.6)';
  c.fillRect(0, 0, W, PLAY_H);
  c.textAlign = 'center';
  c.fillStyle = '#fff';
  c.font = 'bold 42px system-ui, sans-serif';
  c.fillText(game.status === 'won' ? "Santa's army is held back!" : 'The village has fallen.', W / 2, PLAY_H / 2 - 10);
  c.font = '20px system-ui, sans-serif';
  c.fillText(
    game.status === 'won' ? 'You survived one whole minute. Ho ho ho... for now.' : `You held out for ${Math.floor(game.elapsed)} seconds.`,
    W / 2,
    PLAY_H / 2 + 30,
  );
  c.fillStyle = '#ffe9a6';
  c.fillText('Click or press R to play again', W / 2, PLAY_H / 2 + 72);
}

function draw(): void {
  const c = ctx!;
  c.clearRect(0, 0, W, H);
  drawGround();
  drawPath();
  drawVillage();
  for (const t of game.towers) {
    if (game.mouse && Math.hypot(game.mouse.x - t.x, game.mouse.y - t.y) < 24) {
      drawRange(t.x, t.y, TOWER_KINDS[t.kind].range, 'rgba(255,255,255,0.18)');
    }
  }
  for (const t of game.towers) drawTower(t);
  drawGhost();
  for (const e of game.enemies) drawEnemy(e);
  for (const f of game.flashes) drawFlash(f);
  drawToolbar();
  drawHud();
  if (game.status !== 'playing') drawOverlay();
}

// ---- loop -----------------------------------------------------------------

let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
