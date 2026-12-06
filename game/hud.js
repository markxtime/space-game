'use strict';
/* hud.js — 界面层：顶部资源条、小地图、发现日志、操作按钮、
   提示横幅与各状态覆盖画面（标题/暂停/失败/胜利）。
   每一帧重建 state.uiButtons，供 main.js 做点击命中检测。 */

const HUD = {
  PANEL: 'rgba(6, 18, 32, 0.82)',
  BORDER: 'rgba(127, 212, 255, 0.35)',
  TEXT: '#eaf6ff',
  DIM: '#9db8cc',
  CYAN: '#7fd4ff',
  AMBER: '#ffb454',
  GREEN: '#6effbe',
  RED: '#ff6a6a',
};

function drawHUD(ctx, state) {
  state.uiButtons = [];
  drawTopBar(ctx, state);
  drawLogPanel(ctx, state);
  drawMinimap(ctx, state);
  drawHints(ctx, state);
  drawActionButtons(ctx, state);
  drawToast(ctx, state);
  if (state.mode === 'title') drawTitleScreen(ctx, state);
  else if (state.mode === 'paused') drawPausedScreen(ctx, state);
  else if (state.mode === 'failed') drawFailedScreen(ctx, state);
  else if (state.mode === 'victory') drawVictoryScreen(ctx, state);
}

/* ---- 顶部资源条 ---- */
function drawTopBar(ctx, state) {
  const ship = state.ship;
  ctx.fillStyle = HUD.PANEL;
  ctx.fillRect(0, 0, 1280, 54);
  ctx.strokeStyle = HUD.BORDER;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 54.5);
  ctx.lineTo(1280, 54.5);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillStyle = HUD.CYAN;
  ctx.fillText('ASTRA DRIFT', 16, 28);
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = HUD.DIM;
  ctx.fillText('深空测绘 · K-442 星域', 138, 29);

  let x = 300;
  x = drawResourceBar(ctx, x, 12, 150, '燃料', ship.fuel, 100, fuelColor(ship.fuel));
  x = drawResourceBar(ctx, x + 16, 12, 130, '船体', ship.hull, 100, hullColor(ship.hull));
  x = drawChip(ctx, x + 16, '数据', String(state.data), HUD.CYAN);
  x = drawChip(ctx, x + 10, '遗物', String(state.artifacts), '#c78bff');
  x = drawChip(ctx, x + 10, '星图', surveyedCount(state) + '/' + SURVEY_TARGET, HUD.GREEN);
  x = drawChip(ctx, x + 10, '时间', formatClock(state.time), HUD.TEXT);
  drawChip(ctx, x + 10, '分数', String(scoreOf(state)), HUD.AMBER);
  ctx.textBaseline = 'alphabetic';
}

function fuelColor(f) { return f > 50 ? '#6effbe' : (f > 25 ? '#ffb454' : '#ff6a6a'); }
function hullColor(h) { return h > 50 ? '#6effbe' : (h > 25 ? '#ffb454' : '#ff6a6a'); }

function scoreOf(state) {
  return state.data + state.artifacts * 50 + surveyedCount(state) * 25;
}

function drawResourceBar(ctx, x, y, w, label, value, max, color) {
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = HUD.DIM;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y + 15);
  const bx = x + 34;
  const bw = w - 34;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  roundRectPath(ctx, bx, y + 7, bw, 14, 7);
  ctx.fill();
  ctx.fillStyle = color;
  roundRectPath(ctx, bx, y + 7, Math.max(6, bw * clamp(value / max, 0, 1)), 14, 7);
  ctx.fill();
  ctx.fillStyle = HUD.TEXT;
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText(String(Math.ceil(value)), bx + bw + 6, y + 15);
  ctx.textBaseline = 'alphabetic';
  return x + w + 30;
}

function drawChip(ctx, x, label, value, color) {
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = HUD.DIM;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const lw = ctx.measureText(label).width;
  ctx.fillText(label, x, 28);
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillStyle = color;
  ctx.fillText(value, x + lw + 6, 28);
  ctx.textBaseline = 'alphabetic';
  const vw = ctx.measureText(value).width;
  return x + lw + 6 + vw + 8;
}

/* ---- 右侧发现日志 ---- */
function drawLogPanel(ctx, state) {
  const px = 1024, py = 62, pw = 240, ph = 470;
  ctx.fillStyle = HUD.PANEL;
  roundRectPath(ctx, px, py, pw, ph, 10);
  ctx.fill();
  ctx.strokeStyle = HUD.BORDER;
  ctx.lineWidth = 1;
  roundRectPath(ctx, px, py, pw, ph, 10);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillStyle = HUD.CYAN;
  ctx.fillText('发现日志', px + 12, py + 20);
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = HUD.DIM;
  ctx.fillText('DISCOVERY LOG', px + 82, py + 20);
  ctx.strokeStyle = HUD.BORDER;
  ctx.beginPath();
  ctx.moveTo(px + 12, py + 32);
  ctx.lineTo(px + pw - 12, py + 32);
  ctx.stroke();

  let y = py + 52;
  if (state.log.length === 0) {
    ctx.fillStyle = HUD.DIM;
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('暂无发现。飞近一个天体，', px + 12, y);
    ctx.fillText('按 E 扫描它。', px + 12, y + 18);
    y += 40;
  }
  const shown = state.log.slice(0, 7);
  for (const entry of shown) {
    const color = entry.kind === 'discovery' ? HUD.GREEN
      : entry.kind === 'victory' ? HUD.AMBER
      : entry.kind === 'warning' ? HUD.RED : HUD.TEXT;
    ctx.font = '10px system-ui, sans-serif';
    ctx.fillStyle = HUD.DIM;
    ctx.fillText(formatClock(entry.t), px + 12, y);
    y += 13;
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = color;
    const lines = wrapText(ctx, entry.text, pw - 24);
    for (const line of lines) {
      ctx.fillText(line, px + 12, y);
      y += 16;
    }
    y += 7;
    if (y > py + ph - 78) break;
  }

  /* 当前目标 */
  const oy = py + ph - 62;
  ctx.fillStyle = 'rgba(127, 212, 255, 0.08)';
  roundRectPath(ctx, px + 10, oy, pw - 20, 52, 8);
  ctx.fill();
  ctx.strokeStyle = HUD.BORDER;
  roundRectPath(ctx, px + 10, oy, pw - 20, 52, 8);
  ctx.stroke();
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillStyle = HUD.AMBER;
  ctx.fillText('当前目标', px + 20, oy + 16);
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = HUD.TEXT;
  const objLines = wrapText(ctx, currentObjective(state), pw - 40);
  ctx.fillText(objLines[0] || '', px + 20, oy + 34);
  if (objLines[1]) ctx.fillText(objLines[1], px + 20, oy + 48);
}

/* ---- 左下小地图 ---- */
function drawMinimap(ctx, state) {
  const mx = 16, my = 556, mw = 230, mh = 148;
  const sx = mw / WORLD_W, sy = mh / WORLD_H;
  ctx.fillStyle = HUD.PANEL;
  roundRectPath(ctx, mx, my, mw, mh, 10);
  ctx.fill();
  ctx.strokeStyle = HUD.BORDER;
  ctx.lineWidth = 1;
  roundRectPath(ctx, mx, my, mw, mh, 10);
  ctx.stroke();
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillStyle = HUD.CYAN;
  ctx.textAlign = 'left';
  ctx.fillText('星图', mx + 10, my + 16);

  /* 恒星 */
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath();
  ctx.arc(mx + SUN.x * sx, my + SUN.y * sy, 5, 0, Math.PI * 2);
  ctx.fill();
  /* 天体 */
  for (const b of BODIES) {
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.arc(mx + b.x * sx, my + b.y * sy, state.surveyed[b.id] ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (state.surveyed[b.id]) {
      ctx.strokeStyle = '#6effbe';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(mx + b.x * sx, my + b.y * sy, 7.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  /* 燃料罐 */
  ctx.fillStyle = '#ffb454';
  for (const c of state.canisters) {
    ctx.fillRect(mx + c.x * sx - 2, my + c.y * sy - 2, 4, 4);
  }
  /* 导航点 */
  if (state.waypoint) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    const wx = mx + state.waypoint.x * sx, wy = my + state.waypoint.y * sy;
    ctx.beginPath();
    ctx.moveTo(wx - 4, wy - 4); ctx.lineTo(wx + 4, wy + 4);
    ctx.moveTo(wx + 4, wy - 4); ctx.lineTo(wx - 4, wy + 4);
    ctx.stroke();
  }
  /* 飞船 */
  const shipX = mx + state.ship.x * sx;
  const shipY = my + state.ship.y * sy;
  ctx.fillStyle = '#ffffff';
  ctx.save();
  ctx.translate(shipX, shipY);
  ctx.rotate(state.ship.angle);
  ctx.beginPath();
  ctx.moveTo(7, 0);
  ctx.lineTo(-5, -5);
  ctx.lineTo(-5, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  /* 可视范围框 */
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.strokeRect(mx + state.camera.x * sx, my + state.camera.y * sy, 1280 * sx, 720 * sy);
}

/* ---- 底部操作提示 ---- */
function drawHints(ctx, state) {
  ctx.textAlign = 'center';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(234, 246, 255, 0.75)';
  let hint = 'WASD / 方向键 推进 · 鼠标点击 设导航点 · E 扫描 · F 停靠 · P 暂停 · M 静音';
  if (state.docked) hint = '已停靠：燃料自动补给 · 按 1 推进升级 · 按 2 船体修复 · 按 F 或推进键离站';
  ctx.fillText(hint, 640, 712);
  ctx.textAlign = 'left';
}

/* ---- 可点击的操作按钮（同时记录命中矩形） ---- */
function drawActionButtons(ctx, state) {
  if (state.mode !== 'playing') return;
  const near = nearestBody(state.ship.x, state.ship.y);
  const inScan = near.body && near.edgeDist < scanRangeOf(state, near.body)
    && !state.surveyed[near.body.id] && !state.scan;
  const nearStation = dist(state.ship.x, state.ship.y, 600, 2100) < 70 + 150;

  if (inScan) {
    drawButton(ctx, state, 'scan', 560, 640, 160, 40, '扫描 [E]', HUD.CYAN);
  } else if (state.scan) {
    drawButton(ctx, state, 'scanning', 560, 640, 160, 40,
      '扫描中 ' + Math.floor(state.scan.progress * 100) + '%', HUD.AMBER);
  }
  if (nearStation && !state.docked) {
    drawButton(ctx, state, 'dock', 560, 640, 160, 40, '停靠 [F]', HUD.GREEN);
  }
  if (state.docked) {
    drawButton(ctx, state, 'undock', 560, 640, 160, 40, '离站 [F]', HUD.GREEN);
    drawDockPanel(ctx, state);
  }
}

function drawButton(ctx, state, id, x, y, w, h, label, color) {
  const hover = state.input.mouseX >= x && state.input.mouseX <= x + w
    && state.input.mouseY >= y && state.input.mouseY <= y + h;
  ctx.fillStyle = hover ? 'rgba(127, 212, 255, 0.28)' : 'rgba(6, 18, 32, 0.85)';
  roundRectPath(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  roundRectPath(ctx, x, y, w, h, 8);
  ctx.stroke();
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  state.uiButtons.push({ id: id, x: x, y: y, w: w, h: h });
}

/* 停靠面板：升级与修复购买。 */
function drawDockPanel(ctx, state) {
  const px = 400, py = 380, pw = 480, ph = 150;
  ctx.fillStyle = HUD.PANEL;
  roundRectPath(ctx, px, py, pw, ph, 10);
  ctx.fill();
  ctx.strokeStyle = HUD.BORDER;
  ctx.lineWidth = 1;
  roundRectPath(ctx, px, py, pw, ph, 10);
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillStyle = HUD.CYAN;
  ctx.fillText('灯塔站 · 补给终端', px + 16, py + 26);
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = HUD.TEXT;
  const engCost = state.upgrades.engine === 0 ? 20 : (state.upgrades.engine === 1 ? 35 : null);
  const engLabel = engCost === null ? '推进效率 MAX（省油 35%）'
    : '推进效率 Lv' + (state.upgrades.engine + 1) + '（省油 ' + (state.upgrades.engine === 0 ? '20%' : '35%') + '）— ' + engCost + ' 数据 [1]';
  ctx.fillText(engLabel, px + 16, py + 56);
  ctx.fillText('船体修复 +40 — 15 数据 [2]', px + 16, py + 80);
  ctx.fillStyle = HUD.DIM;
  ctx.fillText('燃料自动补给中…  数据：' + state.data + '  ·  推进等级：' + state.upgrades.engine + '/2', px + 16, py + 110);
  ctx.fillStyle = HUD.AMBER;
  ctx.fillText('按 F 或推进键离站', px + 16, py + 134);
  if (engCost !== null) {
    state.uiButtons.push({ id: 'buy-engine', x: px + 16, y: py + 40, w: 440, h: 22 });
  }
  state.uiButtons.push({ id: 'buy-repair', x: px + 16, y: py + 64, w: 440, h: 22 });
}

/* ---- 发现提示横幅 ---- */
function drawToast(ctx, state) {
  if (!state.toast || state.time > state.toast.until) return;
  const remain = state.toast.until - state.time;
  ctx.globalAlpha = clamp(remain, 0, 1);
  ctx.textAlign = 'center';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillStyle = '#ffe9a8';
  ctx.shadowColor = 'rgba(255, 200, 80, 0.8)';
  ctx.shadowBlur = 16;
  ctx.fillText(state.toast.title, 640, 108);
  ctx.shadowBlur = 0;
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillStyle = HUD.TEXT;
  ctx.fillText(state.toast.sub, 640, 134);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

/* ---- 覆盖画面 ---- */
function dimScreen(ctx) {
  ctx.fillStyle = 'rgba(2, 6, 14, 0.72)';
  ctx.fillRect(0, 0, 1280, 720);
}

function drawTitleScreen(ctx, state) {
  dimScreen(ctx);
  ctx.textAlign = 'center';
  ctx.font = 'bold 54px system-ui, sans-serif';
  ctx.fillStyle = '#eaf6ff';
  ctx.shadowColor = 'rgba(127, 212, 255, 0.9)';
  ctx.shadowBlur = 24;
  ctx.fillText('ASTRA DRIFT', 640, 190);
  ctx.shadowBlur = 0;
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillStyle = HUD.CYAN;
  ctx.fillText('深 空 测 绘', 640, 228);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = HUD.TEXT;
  ctx.fillText('你是 K-442 星域唯一的测绘员。燃料有限，时间在走——', 640, 290);
  ctx.fillText('六个天体等你扫描，黑匣子与碑文会改变你的航线。', 640, 314);
  ctx.fillStyle = HUD.DIM;
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('WASD / 方向键 推进（有惯性漂移）· 鼠标点击 设导航点 · E 扫描 · F 停靠补给', 640, 360);
  ctx.fillText('躲开小行星带，别靠恒星太近。扫描全部 6 个天体即完成星图。', 640, 382);

  drawButton(ctx, state, 'start', 540, 430, 200, 52, '开始任务 ▶', HUD.GREEN);
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = HUD.DIM;
  ctx.fillText('或按 Enter 开始 · 浏览器打开即可离线游玩', 640, 512);
  ctx.textAlign = 'left';
}

function drawPausedScreen(ctx, state) {
  dimScreen(ctx);
  ctx.textAlign = 'center';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillStyle = HUD.TEXT;
  ctx.fillText('已暂停', 640, 330);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = HUD.DIM;
  ctx.fillText('按 P 继续 · 按 R 重新开始', 640, 368);
  ctx.textAlign = 'left';
}

function drawFailedScreen(ctx, state) {
  dimScreen(ctx);
  ctx.textAlign = 'center';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillStyle = HUD.RED;
  ctx.fillText('任务失败', 640, 300);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = HUD.TEXT;
  ctx.fillText('船体损毁。星图进度 ' + surveyedCount(state) + '/' + SURVEY_TARGET + '，分数 ' + scoreOf(state) + '。', 640, 340);
  drawButton(ctx, state, 'restart', 540, 390, 200, 52, '重新开始 [R]', HUD.GREEN);
  ctx.textAlign = 'left';
}

function drawVictoryScreen(ctx, state) {
  dimScreen(ctx);
  ctx.textAlign = 'center';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillStyle = '#ffe9a8';
  ctx.shadowColor = 'rgba(255, 200, 80, 0.9)';
  ctx.shadowBlur = 20;
  ctx.fillText('星图完成 · 100%', 640, 250);
  ctx.shadowBlur = 0;
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = HUD.TEXT;
  ctx.fillText('六个天体全部测绘。K-442 星域从此有了名字。', 640, 296);
  const rating = state.time < 420 ? 'S' : (state.time < 600 ? 'A' : 'B');
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = HUD.DIM;
  ctx.fillText('用时 ' + formatClock(state.time) + '  ·  数据 ' + state.data + '  ·  遗物 ' + state.artifacts
    + '  ·  分数 ' + scoreOf(state) + '  ·  评级 ' + rating, 640, 336);
  drawButton(ctx, state, 'restart', 540, 390, 200, 52, '再飞一次 [R]', HUD.GREEN);
  ctx.textAlign = 'left';
}

/* 按宽度折行（中文按字符折）。 */
function wrapText(ctx, text, maxWidth) {
  const lines = [];
  let line = '';
  for (const ch of text) {
    if (ctx.measureText(line + ch).width > maxWidth && line.length > 0) {
      lines.push(line);
      line = ch;
    } else {
      line += ch;
    }
  }
  if (line) lines.push(line);
  return lines;
}
