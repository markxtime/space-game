'use strict';
/* planets.js — 星系天体数据与绘制。
   每个天体都是手绘的 canvas 图形：熔岩裂缝、冰原、气态巨行星的
   条带与风暴眼、空间站的旋转环、残骸、遗迹石碑，全部程序化生成，
   不使用任何外部图片。 */

const SUN = { id: 'sun', name: 'K-442', sub: 'G型主序星', x: 3000, y: 2100, r: 220 };

/* 六个可探索天体：位置、半径、种类、颜色。扫描全部六个即完成星图。 */
const BODIES = [
  { id: 'station',  name: '灯塔站',  en: 'LUMEN STATION', x: 600,  y: 2100, r: 70,  kind: 'station', color: '#7fd4ff' },
  { id: 'pyra',     name: '熔炉',    en: 'PYRA-1',         x: 1800, y: 950,  r: 95,  kind: 'lava',    color: '#ff7a3c' },
  { id: 'glacies',  name: '霜原',    en: 'GLACIES',        x: 3300, y: 2700, r: 115, kind: 'ice',     color: '#a8d8ff' },
  { id: 'nimbus',   name: '云海',    en: 'NIMBUS',         x: 4700, y: 1150, r: 175, kind: 'gas',     color: '#e8c98a' },
  { id: 'derelict', name: '幽灵坞',  en: 'DERELICT',       x: 2550, y: 3500, r: 60,  kind: 'wreck',   color: '#9aa7b5' },
  { id: 'xeno',     name: '碑林',    en: 'XENO',           x: 5250, y: 3050, r: 85,  kind: 'ruins',   color: '#c78bff' },
];

function bodyById(id) {
  for (const b of BODIES) if (b.id === id) return b;
  return null;
}

/* 扫描距离：天体半径 + 基础 300；拿到黑匣子后扫描仪范围 +40%。 */
function scanRangeOf(state, body) {
  const boost = state.scannerBoost ? 1.4 : 1;
  return (body.r + 300) * boost;
}

function nearestBody(x, y) {
  let best = null;
  let bestD = Infinity;
  for (const b of BODIES) {
    const d = dist(x, y, b.x, b.y) - b.r;
    if (d < bestD) { bestD = d; best = b; }
  }
  return { body: best, edgeDist: bestD };
}

/* 恒星绘制：炽热核心 + 光晕 + 日珥抖动。 */
function drawSun(ctx, cam, time) {
  const sx = SUN.x - cam.x;
  const sy = SUN.y - cam.y;
  if (sx < -400 || sx > 1680 || sy < -400 || sy > 1120) return;
  const flicker = 1 + 0.03 * Math.sin(time * 2.3);
  const halo = ctx.createRadialGradient(sx, sy, SUN.r * 0.4, sx, sy, SUN.r * 2.4);
  halo.addColorStop(0, 'rgba(255, 210, 120, 0.55)');
  halo.addColorStop(0.4, 'rgba(255, 150, 60, 0.18)');
  halo.addColorStop(1, 'rgba(255, 150, 60, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(sx, sy, SUN.r * 2.4, 0, Math.PI * 2);
  ctx.fill();

  const core = ctx.createRadialGradient(sx, sy, 0, sx, sy, SUN.r * flicker);
  core.addColorStop(0, '#fff6d8');
  core.addColorStop(0.55, '#ffd76a');
  core.addColorStop(0.85, '#ff9a3c');
  core.addColorStop(1, '#ff6a1f');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(sx, sy, SUN.r * flicker, 0, Math.PI * 2);
  ctx.fill();

  /* 表面颗粒：少量亮斑模拟翻滚的等离子体。 */
  const rng = mulberry32(77);
  ctx.fillStyle = 'rgba(255, 240, 190, 0.5)';
  for (let i = 0; i < 14; i++) {
    const a = rng() * Math.PI * 2;
    const rr = rng() * SUN.r * 0.82;
    ctx.beginPath();
    ctx.arc(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr, 6 + rng() * 14, 0, Math.PI * 2);
    ctx.fill();
  }
  drawBodyLabel(ctx, sx, sy - SUN.r - 26, SUN.name, SUN.sub, '#ffd76a');
}

/* 按种类画天体表面。sx/sy 为屏幕坐标。 */
function drawBody(ctx, body, cam, time, surveyed) {
  const sx = body.x - cam.x;
  const sy = body.y - cam.y;
  if (sx < -320 || sx > 1600 || sy < -320 || sy > 1040) return;

  /* 光晕 */
  const halo = ctx.createRadialGradient(sx, sy, body.r * 0.7, sx, sy, body.r * 1.9);
  halo.addColorStop(0, hexA(body.color, 0.22));
  halo.addColorStop(1, hexA(body.color, 0));
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(sx, sy, body.r * 1.9, 0, Math.PI * 2);
  ctx.fill();

  if (body.kind === 'station') drawStation(ctx, sx, sy, body, time);
  else if (body.kind === 'lava') drawLavaPlanet(ctx, sx, sy, body, time);
  else if (body.kind === 'ice') drawIcePlanet(ctx, sx, sy, body, time);
  else if (body.kind === 'gas') drawGasGiant(ctx, sx, sy, body, time);
  else if (body.kind === 'wreck') drawWreck(ctx, sx, sy, body, time);
  else if (body.kind === 'ruins') drawRuins(ctx, sx, sy, body, time);

  /* 已扫描标记：青色勾选环 + 居中文字，避免与名称挤在一起 */
  if (surveyed) {
    ctx.strokeStyle = 'rgba(110, 255, 190, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, body.r + 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#6effbe';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('✓ 已测绘', sx, sy - body.r - 32);
    ctx.textAlign = 'left';
  }

  drawBodyLabel(ctx, sx, sy - body.r - 10, body.name + ' ' + body.en, bodyLabelSuffix(body), body.color);
}

function bodyLabelSuffix(body) {
  if (body.kind === 'station') return '补给 · 升级';
  if (body.kind === 'wreck') return '残骸';
  if (body.kind === 'ruins') return '遗迹';
  return '行星';
}

function drawBodyLabel(ctx, x, y, main, sub, color) {
  ctx.textAlign = 'center';
  /* 深色描边：名字压在亮色行星表面时仍能读清 */
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(2, 6, 14, 0.85)';
  ctx.fillText(main, x + 1, y + 1);
  ctx.fillStyle = '#eaf6ff';
  ctx.fillText(main, x, y);
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(2, 6, 14, 0.85)';
  ctx.fillText(sub, x + 1, y + 16);
  ctx.fillStyle = color;
  ctx.fillText(sub, x, y + 15);
  ctx.textAlign = 'left';
}

function hexA(hex, alpha) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + alpha + ')';
}

/* ---- 各类天体表面 ---- */

function drawLavaPlanet(ctx, sx, sy, body, time) {
  const r = body.r;
  const g = ctx.createRadialGradient(sx - r * 0.3, sy - r * 0.3, r * 0.1, sx, sy, r);
  g.addColorStop(0, '#5a1408');
  g.addColorStop(0.7, '#3a0d05');
  g.addColorStop(1, '#1c0602');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fill();
  /* 发光裂缝：随时间呼吸 */
  const rng = mulberry32(11);
  ctx.strokeStyle = 'rgba(255, ' + Math.floor(110 + 60 * Math.sin(time * 2)) + ', 40, 0.9)';
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 7; i++) {
    const a0 = rng() * Math.PI * 2;
    const a1 = a0 + 0.5 + rng() * 0.8;
    ctx.beginPath();
    ctx.arc(sx, sy, r * (0.25 + rng() * 0.6), a0, a1);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255, 190, 90, 0.85)';
  for (let i = 0; i < 5; i++) {
    const a = rng() * Math.PI * 2;
    const rr = rng() * r * 0.7;
    ctx.beginPath();
    ctx.arc(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr, 3 + rng() * 5, 0, Math.PI * 2);
    ctx.fill();
  }
  shadeSphere(ctx, sx, sy, r);
}

function drawIcePlanet(ctx, sx, sy, body, time) {
  const r = body.r;
  const g = ctx.createRadialGradient(sx - r * 0.35, sy - r * 0.35, r * 0.1, sx, sy, r);
  g.addColorStop(0, '#dfeeff');
  g.addColorStop(0.55, '#9cc8ee');
  g.addColorStop(1, '#4d7ea8');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fill();
  /* 冰裂纹与蓝斑 */
  const rng = mulberry32(23);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 9; i++) {
    const a0 = rng() * Math.PI * 2;
    const a1 = a0 + 0.4 + rng() * 0.9;
    ctx.beginPath();
    ctx.arc(sx, sy, r * (0.3 + rng() * 0.6), a0, a1);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(70, 130, 190, 0.35)';
  for (let i = 0; i < 6; i++) {
    const a = rng() * Math.PI * 2;
    const rr = rng() * r * 0.65;
    ctx.beginPath();
    ctx.ellipse(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr, 10 + rng() * 18, 6 + rng() * 10, rng() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  /* 极冠 */
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.beginPath();
  ctx.ellipse(sx, sy - r * 0.82, r * 0.55, r * 0.2, 0, Math.PI, 0);
  ctx.fill();
  shadeSphere(ctx, sx, sy, r);
}

function drawGasGiant(ctx, sx, sy, body, time) {
  const r = body.r;
  const bands = ['#e8c98a', '#c89a5e', '#f0dcb0', '#b98a4e', '#e2b878', '#a87c46', '#f4e2b8'];
  ctx.save();
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.clip();
  for (let i = 0; i < bands.length; i++) {
    ctx.fillStyle = bands[i];
    const y0 = sy - r + (i * 2 * r) / bands.length;
    ctx.fillRect(sx - r, y0, r * 2, (2 * r) / bands.length + 1);
  }
  /* 风暴眼：缓慢漂移的椭圆 */
  const stormX = sx + r * 0.25 + Math.sin(time * 0.15) * 12;
  const stormY = sy + r * 0.3;
  ctx.fillStyle = '#c65a3c';
  ctx.beginPath();
  ctx.ellipse(stormX, stormY, r * 0.28, r * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e07850';
  ctx.beginPath();
  ctx.ellipse(stormX, stormY, r * 0.18, r * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  /* 湍流细纹 */
  const rng = mulberry32(41);
  ctx.strokeStyle = 'rgba(120, 80, 30, 0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 10; i++) {
    const yy = sy - r + rng() * 2 * r;
    ctx.beginPath();
    ctx.moveTo(sx - r, yy);
    ctx.bezierCurveTo(sx - r * 0.3, yy + (rng() - 0.5) * 18, sx + r * 0.3, yy + (rng() - 0.5) * 18, sx + r, yy);
    ctx.stroke();
  }
  ctx.restore();
  shadeSphere(ctx, sx, sy, r);
}

function drawStation(ctx, sx, sy, body, time) {
  const r = body.r;
  /* 旋转外环 */
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(time * 0.25);
  ctx.strokeStyle = '#8fb8d8';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.95, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#cfe6f5';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  /* 辐条 */
  ctx.strokeStyle = '#7fa8c8';
  ctx.lineWidth = 4;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + time * 0.25;
    ctx.beginPath();
    ctx.moveTo(sx + Math.cos(a) * r * 0.2, sy + Math.sin(a) * r * 0.2);
    ctx.lineTo(sx + Math.cos(a) * r * 0.95, sy + Math.sin(a) * r * 0.95);
    ctx.stroke();
  }
  /* 中央舱 */
  const g = ctx.createRadialGradient(sx - 8, sy - 8, 2, sx, sy, r * 0.42);
  g.addColorStop(0, '#e8f4ff');
  g.addColorStop(1, '#5a7f9e');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(sx, sy, r * 0.42, 0, Math.PI * 2);
  ctx.fill();
  /* 信号灯闪烁 */
  const blink = Math.sin(time * 4) > 0;
  ctx.fillStyle = blink ? '#ff5a5a' : '#7a2a2a';
  ctx.beginPath();
  ctx.arc(sx, sy - r * 0.42, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6effbe';
  ctx.beginPath();
  ctx.arc(sx + r * 0.4, sy + r * 0.12, 3, 0, Math.PI * 2);
  ctx.fill();
}

function drawWreck(ctx, sx, sy, body, time) {
  const r = body.r;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(-0.35);
  /* 断裂船体：两块不对称残骸 */
  ctx.fillStyle = '#5d6b7a';
  ctx.beginPath();
  ctx.moveTo(-r * 0.9, -r * 0.25);
  ctx.lineTo(-r * 0.1, -r * 0.55);
  ctx.lineTo(r * 0.15, -r * 0.1);
  ctx.lineTo(-r * 0.2, r * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#46525f';
  ctx.beginPath();
  ctx.moveTo(r * 0.25, r * 0.15);
  ctx.lineTo(r * 0.95, -r * 0.3);
  ctx.lineTo(r * 0.7, r * 0.45);
  ctx.lineTo(r * 0.3, r * 0.6);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#7c8a99';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-r * 0.6, -r * 0.1);
  ctx.lineTo(r * 0.5, r * 0.2);
  ctx.stroke();
  /* 电火花：间歇闪烁 */
  if (Math.sin(time * 7) > 0.55) {
    ctx.fillStyle = '#ffe27a';
    ctx.beginPath();
    ctx.arc(r * 0.15, -r * 0.05, 4 + Math.random() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  /* 漂浮碎片 */
  const rng = mulberry32(55);
  ctx.fillStyle = 'rgba(150, 165, 180, 0.8)';
  for (let i = 0; i < 8; i++) {
    const a = rng() * Math.PI * 2;
    const rr = r * (1.25 + rng() * 0.5);
    const wob = Math.sin(time * 0.8 + i) * 4;
    ctx.fillRect(sx + Math.cos(a) * rr + wob, sy + Math.sin(a) * rr, 3, 3);
  }
}

function drawRuins(ctx, sx, sy, body, time) {
  const r = body.r;
  const g = ctx.createRadialGradient(sx - r * 0.3, sy - r * 0.3, r * 0.1, sx, sy, r);
  g.addColorStop(0, '#5a4a7a');
  g.addColorStop(0.7, '#3a2c55');
  g.addColorStop(1, '#1e1533');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fill();
  /* 发光石碑：环形排列的矩形碑 */
  const pulse = 0.6 + 0.4 * Math.sin(time * 1.4);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.3;
    const bx = sx + Math.cos(a) * r * 0.55;
    const by = sy + Math.sin(a) * r * 0.55;
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(a + Math.PI / 2);
    ctx.fillStyle = 'rgba(140, 230, 255, ' + (0.35 + 0.45 * pulse) + ')';
    ctx.shadowColor = '#7fe8ff';
    ctx.shadowBlur = 12;
    ctx.fillRect(-4, -16, 8, 32);
    ctx.restore();
  }
  ctx.shadowBlur = 0;
  /* 中央大碑 */
  ctx.fillStyle = 'rgba(180, 240, 255, ' + (0.5 + 0.4 * pulse) + ')';
  ctx.shadowColor = '#9ff0ff';
  ctx.shadowBlur = 18;
  ctx.fillRect(sx - 5, sy - 26, 10, 52);
  ctx.shadowBlur = 0;
  shadeSphere(ctx, sx, sy, r);
}

/* 球面明暗：左上亮、右下暗，统一各行星的立体感。 */
function shadeSphere(ctx, sx, sy, r) {
  const g = ctx.createRadialGradient(sx - r * 0.4, sy - r * 0.4, r * 0.2, sx, sy, r * 1.05);
  g.addColorStop(0, 'rgba(255, 255, 255, 0.10)');
  g.addColorStop(0.6, 'rgba(0, 0, 0, 0)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0.45)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fill();
}
