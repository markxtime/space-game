'use strict';
/* main.js — 游戏入口：状态机、主循环、扫描/停靠/碰撞规则、
   场景预设（供截图复现真实游戏状态）与错误上报。
   打开 game/index.html 即可离线游玩，不发起任何网络请求。 */

/* 页面错误上报：写进 #err，供 headless 实测检查。 */
window.addEventListener('error', function (e) {
  const d = document.getElementById('err');
  if (d) {
    d.style.display = 'block';
    d.textContent += 'ERR: ' + e.message + ' @' + (e.filename || '') + ':' + (e.lineno || '') + '\n';
  }
});

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const input = createInput(canvas);
const pressed = makeEdgeTracker(input);

/* ---- 游戏状态 ---- */
function createState() {
  return {
    mode: 'title', /* title | playing | paused | failed | victory */
    time: 0,
    ship: createShip(600, 2100),
    surveyed: {},
    log: [],
    data: 0,
    artifacts: 0,
    scannerBoost: false,
    scan: null,      /* {body, progress, hold} */
    waypoint: null,  /* {x, y} */
    docked: false,
    upgrades: { engine: 0 },
    toast: null,
    shake: 0,
    canisters: [
      { x: 1400, y: 2400, taken: false },
      { x: 3950, y: 1850, taken: false },
      { x: 4950, y: 2250, taken: false },
    ],
    camera: { x: 0, y: 1740 },
    uiButtons: [],
    input: input,
    stats: { scans: 0, docks: 0, hits: 0 },
    victoryTimer: 0,
    scanTickAcc: 0,
  };
}

let state = createState();

/* ---- 任务开始 / 重开 ---- */
function startMission() {
  state = createState();
  Starfield.init();
  Asteroids.init(3400, 1400, 5000, 2600, 36, 909);
  state.mode = 'playing';
  addLog(state, '从灯塔站出发。星图 0/6，燃料 100%。', 'info');
  addLog(state, '提示：飞近天体按 E 扫描；燃料见底前回站补给。', 'info');
  window.__gameState = state; /* 重开后调试句柄指向新状态对象 */
  SoundFX.ensure();
  SoundFX.resume();
}

/* ---- 扫描 ---- */
function tryStartScan() {
  if (state.scan || state.docked) return;
  const near = nearestBody(state.ship.x, state.ship.y);
  if (!near.body) return;
  if (near.edgeDist > scanRangeOf(state, near.body)) return;
  if (state.surveyed[near.body.id]) return;
  state.scan = { body: near.body, progress: 0, hold: false };
  SoundFX.scanStart();
  addLog(state, '开始扫描 ' + near.body.name + '…', 'info');
}

function updateScan(dt) {
  if (!state.scan) return;
  if (state.scan.hold) return; /* 截图预设：定格在扫描中途 */
  state.scan.progress += dt / 2.5;
  state.scanTickAcc += dt;
  if (state.scanTickAcc > 0.4) {
    state.scanTickAcc = 0;
    SoundFX.scanTick();
  }
  if (state.scan.progress >= 1) {
    const body = state.scan.body;
    state.scan = null;
    applyDiscovery(state, body);
  }
}

/* ---- 停靠 ---- */
function tryDock() {
  if (state.docked) {
    undock();
    return;
  }
  if (dist(state.ship.x, state.ship.y, 600, 2100) > 70 + 150) return;
  state.docked = true;
  state.ship.vx = 0;
  state.ship.vy = 0;
  state.ship.x = 600;
  state.ship.y = 2100 - 120;
  state.stats.docks++;
  SoundFX.dock();
  addLog(state, '已停靠灯塔站，开始补给。', 'info');
}

function undock() {
  state.docked = false;
  state.ship.y -= 40;
  SoundFX.dock();
}

function buyEngine() {
  const cost = state.upgrades.engine === 0 ? 20 : (state.upgrades.engine === 1 ? 35 : null);
  if (cost === null) return;
  if (state.data < cost) {
    showToast(state, '数据不足', '需要 ' + cost + ' 数据，当前 ' + state.data + '。');
    return;
  }
  state.data -= cost;
  state.upgrades.engine++;
  SoundFX.pickup();
  addLog(state, '推进升级 Lv' + state.upgrades.engine + '：燃料消耗降低。', 'info');
  showToast(state, '推进效率提升', '全推力燃料消耗降低 ' + (state.upgrades.engine === 1 ? '20%' : '35%') + '。');
}

function buyRepair() {
  if (state.data < 15) {
    showToast(state, '数据不足', '修复需要 15 数据，当前 ' + state.data + '。');
    return;
  }
  if (state.ship.hull >= 100) {
    showToast(state, '船体完好', '无需修复。');
    return;
  }
  state.data -= 15;
  state.ship.hull = Math.min(100, state.ship.hull + 40);
  SoundFX.pickup();
  addLog(state, '船体修复 +40。', 'info');
}

/* ---- 每帧更新 ---- */
function update(dt) {
  state.time += dt;

  /* 单次按键 */
  if (pressed('KeyP') || pressed('Escape')) {
    state.mode = 'paused';
    SoundFX.setThrust(false);
    return;
  }
  if (pressed('KeyM')) {
    SoundFX.muted = !SoundFX.muted;
    if (SoundFX.muted) SoundFX.setThrust(false);
  }
  if (pressed('KeyE')) tryStartScan();
  if (pressed('KeyF')) tryDock();
  if (state.docked) {
    if (pressed('Digit1')) buyEngine();
    if (pressed('Digit2')) buyRepair();
  }
  if (pressed('KeyR')) { startMission(); return; }

  /* 鼠标点击：先命中界面按钮，否则设导航点 */
  if (input.click) {
    handleClick(input.click);
    input.click = null;
  }

  /* 停靠时：自动补给，飞船不动 */
  if (state.docked) {
    state.ship.fuel = Math.min(100, state.ship.fuel + 35 * dt);
    const tv = thrustVector(input);
    if (tv.x !== 0 || tv.y !== 0) undock();
    updateScan(dt);
    return;
  }

  updateShip(state.ship, input, dt, state.upgrades.engine);
  SoundFX.setThrust(state.ship.thrusting);
  updateScan(dt);
  Asteroids.update(dt);
  updateCanisters();
  updateHazards(dt);
  updateCamera(dt);

  /* 小行星撞击 */
  if (state.ship.invuln <= 0) {
    const rock = Asteroids.checkCollision(state.ship);
    if (rock) {
      state.ship.hull -= 6;
      state.stats.hits++;
      state.ship.invuln = 1.5;
      state.shake = 12;
      const a = angleTo(rock.x, rock.y, state.ship.x, state.ship.y);
      state.ship.vx += Math.cos(a) * 180;
      state.ship.vy += Math.sin(a) * 180;
      SoundFX.hit();
      addLog(state, '撞上小行星！船体 -6。', 'warning');
      if (state.ship.hull <= 0) {
        state.ship.hull = 0;
        state.mode = 'failed';
        SoundFX.setThrust(false);
        addLog(state, '船体损毁，任务失败。', 'warning');
      }
    }
  }

  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 30);

  /* 胜利：星图完成后短暂延迟再结算 */
  if (state.victoryTimer > 0) {
    state.victoryTimer -= dt;
    if (state.victoryTimer <= 0) {
      state.mode = 'victory';
      SoundFX.setThrust(false);
    }
  }
}

function updateCanisters() {
  for (const c of state.canisters) {
    if (c.taken) continue;
    if (dist(state.ship.x, state.ship.y, c.x, c.y) < 30) {
      c.taken = true;
      state.ship.fuel = Math.min(100, state.ship.fuel + 15);
      SoundFX.pickup();
      addLog(state, '回收漂流燃料罐，+15 燃料。', 'info');
      showToast(state, '燃料 +15', '漂流燃料罐已回收。');
    }
  }
}

/* 恒星辐射：离太阳太近持续掉船体。 */
function updateHazards(dt) {
  const dSun = dist(state.ship.x, state.ship.y, SUN.x, SUN.y);
  if (dSun < SUN.r + 160) {
    state.ship.hull -= 2 * dt;
    if (Math.floor(state.time * 2) !== Math.floor((state.time - dt) * 2)) {
      SoundFX.warning();
    }
    if (state.ship.hull <= 0) {
      state.ship.hull = 0;
      state.mode = 'failed';
      SoundFX.setThrust(false);
      addLog(state, '恒星辐射烧毁船体，任务失败。', 'warning');
    }
  }
}

function updateCamera(dt) {
  const tx = clamp(state.ship.x - 640, 0, WORLD_W - 1280);
  const ty = clamp(state.ship.y - 360, 0, WORLD_H - 720);
  state.camera.x = lerp(state.camera.x, tx, Math.min(1, dt * 5));
  state.camera.y = lerp(state.camera.y, ty, Math.min(1, dt * 5));
}

/* ---- 点击处理 ---- */
function handleClick(p) {
  for (const b of state.uiButtons) {
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
      SoundFX.ensure();
      SoundFX.click();
      if (b.id === 'start') startMission();
      else if (b.id === 'restart') startMission();
      else if (b.id === 'scan') tryStartScan();
      else if (b.id === 'dock') tryDock();
      else if (b.id === 'undock') undock();
      else if (b.id === 'buy-engine') buyEngine();
      else if (b.id === 'buy-repair') buyRepair();
      return;
    }
  }
  /* 点空白处：设导航点（世界坐标） */
  if (state.mode === 'playing' && !state.docked) {
    state.waypoint = { x: state.camera.x + p.x, y: state.camera.y + p.y };
    SoundFX.click();
  }
}

/* ---- 渲染 ---- */
function render() {
  const cam = {
    x: state.camera.x + (state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0),
    y: state.camera.y + (state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0),
  };
  Starfield.draw(ctx, cam, state.time);
  drawSun(ctx, cam, state.time);
  for (const b of BODIES) {
    drawBody(ctx, b, cam, state.time, !!state.surveyed[b.id]);
  }
  drawCanisters(ctx, cam);
  Asteroids.draw(ctx, cam);
  drawWaypoint(ctx, cam);
  drawScanRing(ctx, cam);
  drawShip(ctx, state.ship, cam);
  drawHUD(ctx, state);
}

function drawCanisters(ctx, cam) {
  for (const c of state.canisters) {
    if (c.taken) continue;
    const sx = c.x - cam.x, sy = c.y - cam.y;
    if (sx < -30 || sx > 1310 || sy < -30 || sy > 750) continue;
    const bob = Math.sin(state.time * 2 + c.x) * 3;
    ctx.fillStyle = '#ffb454';
    ctx.strokeStyle = '#7a4a10';
    ctx.lineWidth = 1.5;
    roundRectPath(ctx, sx - 9, sy - 7 + bob, 18, 14, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff2d8';
    ctx.font = 'bold 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FUEL', sx, sy + 3 + bob);
    ctx.textAlign = 'left';
  }
}

function drawWaypoint(ctx, cam) {
  if (!state.waypoint || state.mode !== 'playing') return;
  const wx = state.waypoint.x - cam.x;
  const wy = state.waypoint.y - cam.y;
  const sx = state.ship.x - cam.x;
  const sy = state.ship.y - cam.y;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.setLineDash([6, 6]);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(wx, wy);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(wx, wy, 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(wx - 14, wy); ctx.lineTo(wx + 14, wy);
  ctx.moveTo(wx, wy - 14); ctx.lineTo(wx, wy + 14);
  ctx.stroke();
  const d = Math.round(dist(state.ship.x, state.ship.y, state.waypoint.x, state.waypoint.y));
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(d + ' km', wx, wy - 18);
  ctx.textAlign = 'left';
}

function drawScanRing(ctx, cam) {
  if (!state.scan) return;
  const body = state.scan.body;
  const sx = body.x - cam.x, sy = body.y - cam.y;
  const p = state.scan.progress;
  /* 目标圈 + 进度弧 */
  ctx.strokeStyle = 'rgba(127, 212, 255, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 6]);
  ctx.beginPath();
  ctx.arc(sx, sy, body.r + 26, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = '#7fd4ff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(sx, sy, body.r + 26, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2);
  ctx.stroke();
  /* 扫描波纹 */
  const wave = (state.time * 120) % (body.r + 60);
  ctx.strokeStyle = 'rgba(127, 212, 255, ' + (0.5 * (1 - wave / (body.r + 60))) + ')';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(sx, sy, body.r + wave * 0.4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillStyle = '#7fd4ff';
  ctx.textAlign = 'center';
  /* 标签放行星下方：顶部容易撞上资源条与日志面板 */
  ctx.fillText('扫描中 ' + Math.floor(p * 100) + '%', sx, sy + body.r + 34);
  ctx.textAlign = 'left';
}

/* ---- 截图场景预设：用同一套游戏逻辑摆出真实游戏状态 ---- */
function applyScenePreset(scene) {
  if (!scene) return;
  if (scene === 'title') {
    Starfield.init();
    Asteroids.init(3400, 1400, 5000, 2600, 36, 909);
    state.ship.x = 760;
    state.ship.y = 2100;
    state.camera.x = 120;
    state.camera.y = 1740;
    state.mode = 'title';
    return;
  }
  startMission();
  if (scene === 'cruise') {
    /* 探索中：正飞向熔炉，行星在同一画面内，燃料 68%，已有两条日志 */
    state.ship.x = 1620;
    state.ship.y = 1050;
    state.ship.vx = 150;
    state.ship.vy = -60;
    state.ship.angle = -0.35;
    state.ship.fuel = 68;
    state.ship.trail = [
      { x: 1583, y: 1065, life: 0.4 }, { x: 1546, y: 1080, life: 0.3 },
      { x: 1509, y: 1094, life: 0.2 },
    ];
    state.waypoint = { x: 1800, y: 950 };
    state.time = 0;
    state.data = 5;
    state.log = [];
    addLog(state, '从灯塔站出发。星图 0/6，燃料 100%。', 'info');
    state.time = 145;
    addLog(state, '航向已设定：熔炉 PYRA-1，距离约 ' + Math.round(dist(1620, 1050, 1800, 950)) + ' km。', 'info');
    updateCamera(1);
  } else if (scene === 'scan') {
    /* 扫描发现：正在扫描云海，进度 62% */
    state.ship.x = 4500;
    state.ship.y = 1250;
    state.ship.angle = 0.35;
    state.ship.fuel = 54;
    state.time = 180;
    state.data = 35;
    state.surveyed.pyra = true;
    state.scan = { body: bodyById('nimbus'), progress: 0.62, hold: true };
    state.log = [];
    addLog(state, '发现 · 熔岩裂缝：地热喷口！就地抽取 +25 燃料。', 'discovery');
    state.time = 320;
    addLog(state, '开始扫描 云海…', 'info');
    updateCamera(1);
  } else if (scene === 'arrival') {
    /* 抵达行星：刚完成霜原扫描，发现横幅正显示 */
    state.ship.x = 3300;
    state.ship.y = 2500;
    state.ship.vx = 40;
    state.ship.vy = 60;
    state.ship.angle = 1.1;
    state.ship.fuel = 41;
    state.time = 200;
    state.data = 55;
    state.surveyed.pyra = true;
    state.surveyed.glacies = true;
    state.log = [];
    addLog(state, '发现 · 熔岩裂缝：地热喷口！就地抽取 +25 燃料。', 'discovery');
    state.time = 300;
    addLog(state, '回收漂流燃料罐，+15 燃料。', 'info');
    state.time = 410;
    addLog(state, '发现 · 冰下海洋：冰层之下是液态海洋，样本价值 +20 数据。', 'discovery');
    showToast(state, '发现：冰下海洋', '冰层之下是液态海洋，样本价值 +20 数据。');
    updateCamera(1);
  }
}

/* ---- 主循环 ---- */
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (state.mode === 'playing') {
    update(dt);
  } else if (state.mode === 'title') {
    state.time += dt;
    if (pressed('Enter')) startMission();
    if (input.click) { handleClick(input.click); input.click = null; }
  } else {
    /* paused / failed / victory：只响应重开与继续 */
    if (pressed('KeyR') || pressed('Enter')) startMission();
    if (state.mode === 'paused' && pressed('KeyP')) state.mode = 'playing';
    if (input.click) { handleClick(input.click); input.click = null; }
  }
  render();
  requestAnimationFrame(frame);
}

/* 启动 */
Starfield.init();
Asteroids.init(3400, 1400, 5000, 2600, 36, 909);
const sceneParam = new URLSearchParams(window.location.search).get('scene');
applyScenePreset(sceneParam);
window.__gameState = state;
window.__gameReady = true;
requestAnimationFrame(frame);
