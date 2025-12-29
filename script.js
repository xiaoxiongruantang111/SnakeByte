const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const scoreEl = document.getElementById("score");
const highScoreEl = document.getElementById("highScore");
const startBtn = document.getElementById("startBtn");
const pauseBtn = document.getElementById("pauseBtn");
const speedRange = document.getElementById("speedRange");
const speedLabel = document.getElementById("speedLabel");

const grid = 24;
const cell = Math.floor(canvas.width / grid);
const storageKey = "snake_highscore";

let snakes = [];
let dir = { x: 1, y: 0 };
let nextDir = { x: 1, y: 0 };
let foods = [];
const minFoods = 2;
const maxFoods = 6;
let spawnTimer = 0;
const minSpawnMs = 1500;
const maxSpawnMs = 4500;
let aiSpawnTimer = 0;
const minAiSnakes = 2;
const minAiSpawnMs = 3000;
const maxAiSpawnMs = 7000;
let score = 0;
let highScore = Number(localStorage.getItem(storageKey) || 0);
let running = false;
let paused = false;
let gameOver = false;
let last = 0;
let minStepMs = 60;
let maxStepMs = 240;
let stepBaseMs = 120;
let stepMs = 120;
let eatBoost = 0;
let acc = 0;

function levelToMs(level) {
  const lv = Math.max(1, Math.min(10, Number(level)));
  const t = (lv - 1) / 9;
  return Math.round(maxStepMs - t * (maxStepMs - minStepMs));
}

function recomputeStepMs() {
  stepMs = Math.max(minStepMs, stepBaseMs - eatBoost);
}

function randomEmptyCell() {
  let x, y;
  do {
    x = Math.floor(Math.random() * grid);
    y = Math.floor(Math.random() * grid);
  } while (snakes.some(sn => sn.alive && sn.body.some(s => s.x === x && s.y === y)) || foods.some(f => f.x === x && f.y === y));
  return { x, y };
}

function addFood() {
  if (foods.length >= maxFoods) return;
  const p = randomEmptyCell();
  foods.push(p);
}

function ensureMinFoods() {
  while (foods.length < minFoods) addFood();
}

function scheduleNextSpawn() {
  clearTimeout(spawnTimer);
  const delay = Math.floor(minSpawnMs + Math.random() * (maxSpawnMs - minSpawnMs));
  spawnTimer = setTimeout(() => {
    if (!paused && running && !gameOver && foods.length < maxFoods) {
      addFood();
    }
    scheduleNextSpawn();
  }, delay);
}

function countActiveAi() {
  return snakes.filter(s => s.alive && !s.player).length;
}

function addAISnake() {
  const h = randomEmptyCell();
  const rnd = Math.random();
  const d = rnd < 0.25 ? { x: 1, y: 0 } : rnd < 0.5 ? { x: -1, y: 0 } : rnd < 0.75 ? { x: 0, y: 1 } : { x: 0, y: -1 };
  const hue = 180 + Math.floor(Math.random() * 160);
  const col = `hsl(${hue} 80% 45%)`;
  const body = [h, { x: h.x - d.x, y: h.y - d.y }, { x: h.x - 2 * d.x, y: h.y - 2 * d.y }];
  const safe = body.every(p => p.x >= 0 && p.y >= 0 && p.x < grid && p.y < grid);
  snakes.push({ body: safe ? body : [h], dir: { ...d }, nextDir: { ...d }, color: col, alive: true, player: false });
}

function scheduleNextAiSpawn() {
  clearTimeout(aiSpawnTimer);
  const delay = Math.floor(minAiSpawnMs + Math.random() * (maxAiSpawnMs - minAiSpawnMs));
  aiSpawnTimer = setTimeout(() => {
    if (!paused && running && !gameOver && countActiveAi() < minAiSnakes) {
      addAISnake();
    }
    scheduleNextAiSpawn();
  }, delay);
}

function reset() {
  function makeSnake(isPlayer, head, dirInit, color) {
    const body = [head, { x: head.x - dirInit.x, y: head.y - dirInit.y }, { x: head.x - 2 * dirInit.x, y: head.y - 2 * dirInit.y }];
    const safe = body.every(p => p.x >= 0 && p.y >= 0 && p.x < grid && p.y < grid);
    const actualBody = safe ? body : [head];
    return { body: actualBody, dir: { ...dirInit }, nextDir: { ...dirInit }, color, alive: true, player: isPlayer };
  }
  snakes = [];
  const playerHead = { x: 5, y: 12 };
  const playerDir = { x: 1, y: 0 };
  snakes.push(makeSnake(true, playerHead, playerDir, "#0fbf84"));
  for (let i = 0; i < 2; i++) {
    const h = randomEmptyCell();
    const rnd = Math.random();
    const d = rnd < 0.25 ? { x: 1, y: 0 } : rnd < 0.5 ? { x: -1, y: 0 } : rnd < 0.75 ? { x: 0, y: 1 } : { x: 0, y: -1 };
    const hue = 210 + i * 40;
    const col = `hsl(${hue} 80% 45%)`;
    snakes.push(makeSnake(false, h, d, col));
  }
  dir = { x: 1, y: 0 };
  nextDir = { x: 1, y: 0 };
  score = 0;
  stepBaseMs = levelToMs(speedRange?.value || 5);
  eatBoost = 0;
  recomputeStepMs();
  gameOver = false;
  paused = false;
  running = true;
  acc = 0;
  foods = [];
  ensureMinFoods();
  scheduleNextSpawn();
  scheduleNextAiSpawn();
  updateUI();
}

function updateUI() {
  scoreEl.textContent = String(score);
  highScoreEl.textContent = String(highScore);
  pauseBtn.textContent = paused ? "继续" : "暂停/继续";
  startBtn.textContent = "开始/重开";
  if (speedRange && speedLabel) {
    speedLabel.textContent = `Lv ${speedRange.value}`;
  }
}

function placeFood() { addFood(); }

function setDirection(nx, ny) {
  const ps = snakes.find(s => s.player && s.alive);
  if (!ps) return;
  if (nx === -ps.dir.x && ny === -ps.dir.y) return;
  ps.nextDir = { x: nx, y: ny };
}

function tick() {
  if (!running) return;
  requestAnimationFrame(loop);
}

function loop(ts) {
  const dt = ts - last;
  last = ts;
  if (!paused && !gameOver) {
    acc += dt;
    while (acc >= stepMs) {
      acc -= stepMs;
      step();
    }
  }
  render();
  tick();
}

function step() {
  for (const s of snakes) {
    if (!s.alive) continue;
    s.dir = { ...s.nextDir };
  }
  for (const s of snakes) {
    if (!s.alive) continue;
    if (!s.player) {
      const target = foods[0] || { x: grid / 2 | 0, y: grid / 2 | 0 };
      const dx = target.x - s.body[0].x;
      const dy = target.y - s.body[0].y;
      let nx = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 1 : -1) : 0;
      let ny = Math.abs(dx) >= Math.abs(dy) ? 0 : (dy > 0 ? 1 : -1);
      if (nx === -s.dir.x && ny === -s.dir.y) {
        if (s.dir.x === 0) nx = 1, ny = 0; else nx = 0, ny = 1;
      }
      if (Math.random() < 0.08) {
        const r = Math.random();
        nx = r < 0.5 ? (s.dir.y === 0 ? 0 : (Math.random() < 0.5 ? 1 : -1)) : (s.dir.x === 0 ? (Math.random() < 0.5 ? 1 : -1) : 0);
        ny = nx === 0 ? (Math.random() < 0.5 ? 1 : -1) : 0;
        if (nx === -s.dir.x && ny === -s.dir.y) nx = s.dir.x, ny = s.dir.y;
      }
      s.nextDir = { x: nx, y: ny };
      s.dir = { ...s.nextDir };
    }
  }
  const proposals = [];
  for (const s of snakes) {
    if (!s.alive) { proposals.push(null); continue; }
    proposals.push({ s, head: { x: s.body[0].x + s.dir.x, y: s.body[0].y + s.dir.y } });
  }
  for (const p of proposals) {
    if (!p) continue;
    const h = p.head;
    if (h.x < 0 || h.y < 0 || h.x >= grid || h.y >= grid) p.s.alive = false;
  }
  const headMap = new Map();
  for (const p of proposals) {
    if (!p || !p.s.alive) continue;
    const key = `${p.head.x},${p.head.y}`;
    headMap.set(key, (headMap.get(key) || 0) + 1);
  }
  for (const p of proposals) {
    if (!p || !p.s.alive) continue;
    const key = `${p.head.x},${p.head.y}`;
    if (headMap.get(key) > 1) p.s.alive = false;
  }
  const willEat = new Map();
  for (const p of proposals) {
    if (!p || !p.s.alive) continue;
    const idx = foods.findIndex(f => f.x === p.head.x && f.y === p.head.y);
    willEat.set(p.s, idx >= 0);
  }
  const occupied = new Set();
  for (const s of snakes) {
    if (!s.alive) continue;
    for (let i = 0; i < s.body.length; i++) {
      const isTail = i === s.body.length - 1;
      if (isTail && !willEat.get(s)) continue;
      occupied.add(`${s.body[i].x},${s.body[i].y}`);
    }
  }
  for (const p of proposals) {
    if (!p || !p.s.alive) continue;
    const key = `${p.head.x},${p.head.y}`;
    if (occupied.has(key)) p.s.alive = false;
  }
  for (const p of proposals) {
    if (!p || !p.s.alive) continue;
    p.s.body.unshift(p.head);
    if (willEat.get(p.s)) {
      const fIdx = foods.findIndex(f => f.x === p.head.x && f.y === p.head.y);
      if (fIdx >= 0) {
        foods.splice(fIdx, 1);
        ensureMinFoods();
        if (p.s.player) {
          score += 10;
          eatBoost = Math.min(eatBoost + 4, stepBaseMs - minStepMs);
          recomputeStepMs();
        }
      }
    } else {
      p.s.body.pop();
    }
  }
  const playerAlive = snakes.some(s => s.player && s.alive);
  if (!playerAlive) {
    endGame();
    return;
  }
  if (score > highScore) {
    highScore = score;
    localStorage.setItem(storageKey, String(highScore));
  }
  updateUI();
}

function endGame() {
  gameOver = true;
  running = false;
  clearTimeout(spawnTimer);
  clearTimeout(aiSpawnTimer);
}

function renderGrid() {
  ctx.fillStyle = "#f7f8fb";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "#d9deea";
  ctx.lineWidth = 1;
  for (let i = 1; i < grid; i++) {
    ctx.beginPath();
    ctx.moveTo(i * cell + 0.5, 0);
    ctx.lineTo(i * cell + 0.5, canvas.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * cell + 0.5);
    ctx.lineTo(canvas.width, i * cell + 0.5);
    ctx.stroke();
  }
}

function renderSnake() {
  for (const sn of snakes) {
    if (!sn.alive) continue;
    for (let i = 0; i < sn.body.length; i++) {
      const s = sn.body[i];
      const x = s.x * cell;
      const y = s.y * cell;
      ctx.fillStyle = i === 0 ? sn.color : sn.color;
      ctx.fillRect(x + 2, y + 2, cell - 4, cell - 4);
    }
  }
}

function renderFoods() {
  ctx.fillStyle = "#ff3366";
  for (let i = 0; i < foods.length; i++) {
    const f = foods[i];
    const x = f.x * cell + cell / 2;
    const y = f.y * cell + cell / 2;
    ctx.beginPath();
    ctx.arc(x, y, cell * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }
}

function renderOverlay() {
  if (paused || gameOver) {
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#1f2430";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold 28px system-ui";
    if (gameOver) {
      ctx.fillText("游戏结束", canvas.width / 2, canvas.height / 2 - 20);
      ctx.font = "16px system-ui";
      ctx.fillText("按 R 重开 或 点击 开始/重开", canvas.width / 2, canvas.height / 2 + 18);
    } else {
      ctx.fillText("已暂停", canvas.width / 2, canvas.height / 2);
    }
  }
}

function render() {
  renderGrid();
  renderSnake();
  renderFoods();
  renderOverlay();
}

document.addEventListener("keydown", e => {
  if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") { e.preventDefault(); setDirection(0, -1); }
  else if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") { e.preventDefault(); setDirection(0, 1); }
  else if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") { e.preventDefault(); setDirection(-1, 0); }
  else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") { e.preventDefault(); setDirection(1, 0); }
  else if (e.key === " " || e.key === "Spacebar") { e.preventDefault(); togglePause(); }
  else if (e.key === "r" || e.key === "R") { e.preventDefault(); start(); }
});

startBtn.addEventListener("click", () => start());
pauseBtn.addEventListener("click", () => togglePause());
if (speedRange) {
  speedRange.addEventListener("input", () => {
    stepBaseMs = levelToMs(speedRange.value);
    recomputeStepMs();
    updateUI();
  });
}

canvas.addEventListener("contextmenu", e => e.preventDefault());
function getCanvasPoint(e) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const x = (e.clientX - rect.left) * scaleX;
  const y = (e.clientY - rect.top) * scaleY;
  return { x, y };
}

function steerTowardPixel(px, py) {
  const ps = snakes.find(s => s.player && s.alive) || snakes[0];
  const headPx = ps.body[0].x * cell + cell / 2;
  const headPy = ps.body[0].y * cell + cell / 2;
  const dx = px - headPx;
  const dy = py - headPy;
  if (Math.abs(dx) > Math.abs(dy)) {
    setDirection(dx > 0 ? 1 : -1, 0);
  } else {
    setDirection(0, dy > 0 ? 1 : -1);
  }
}
let pointerStart = null;
canvas.addEventListener("pointerdown", e => {
  pointerStart = getCanvasPoint(e);
  canvas.setPointerCapture?.(e.pointerId);
  steerTowardPixel(pointerStart.x, pointerStart.y);
});
canvas.addEventListener("pointermove", e => {
  if (!(e.buttons & 1)) return;
  const cur = getCanvasPoint(e);
  if (!pointerStart) { pointerStart = cur; }
  const dx = cur.x - pointerStart.x;
  const dy = cur.y - pointerStart.y;
  const dist = Math.hypot(dx, dy);
  if (dist >= 6) {
    if (Math.abs(dx) > Math.abs(dy)) {
      setDirection(dx > 0 ? 1 : -1, 0);
    } else {
      setDirection(0, dy > 0 ? 1 : -1);
    }
    pointerStart = cur;
  }
});
canvas.addEventListener("pointerup", e => {
  const end = getCanvasPoint(e);
  if (!pointerStart) {
    steerTowardPixel(end.x, end.y);
  } else {
    const dx = end.x - pointerStart.x;
    const dy = end.y - pointerStart.y;
    const dist = Math.hypot(dx, dy);
    if (dist >= 6) {
      if (Math.abs(dx) > Math.abs(dy)) {
        setDirection(dx > 0 ? 1 : -1, 0);
      } else {
        setDirection(0, dy > 0 ? 1 : -1);
      }
    } else {
      steerTowardPixel(end.x, end.y);
    }
  }
  pointerStart = null;
});
canvas.addEventListener("pointercancel", () => { pointerStart = null; });
canvas.addEventListener("pointerleave", () => { pointerStart = null; });

function start() {
  reset();
  last = performance.now();
  tick();
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  if (paused) {
    running = false;
  } else {
    running = true;
    last = performance.now();
    tick();
  }
  updateUI();
}

updateUI();
render();

