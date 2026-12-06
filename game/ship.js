'use strict';
/* ship.js — 飞船：惯性飞行物理、推进尾焰、拖尾与受击反馈。
   操作手感的关键：推力带来可见加速，松开按键后飞船继续漂移，
   转向平滑跟随推力方向。 */

const SHIP = {
  ACCEL: 320,      /* 推进加速度（单位/秒²） */
  MAX_SPEED: 460,  /* 极速 */
  DRAG: 0.10,      /* 每秒速度衰减率：小到几乎不影响漂移手感 */
  FUEL_DRAIN: 5.5, /* 全推力时每秒燃料消耗 */
  IDLE_DRAIN: 0.10 /* 待机每秒燃料消耗 */
};

function createShip(x, y) {
  return {
    x: x, y: y, vx: 0, vy: 0,
    angle: -Math.PI / 2, /* 初始朝上 */
    fuel: 100, hull: 100,
    thrusting: false, thrustX: 0, thrustY: 0,
    invuln: 0,           /* 受击后无敌秒数 */
    flame: 0,            /* 尾焰长度 0..1（平滑） */
    trail: [],           /* 拖尾粒子 {x, y, life} */
  };
}

/* 每帧更新：推力 -> 加速度 -> 漂移 -> 燃料消耗。返回是否在推进。 */
function updateShip(ship, input, dt, engineLevel) {
  const tv = thrustVector(input);
  const drainScale = engineLevel === 0 ? 1 : (engineLevel === 1 ? 0.8 : 0.65);
  ship.thrusting = false;

  if ((tv.x !== 0 || tv.y !== 0) && ship.fuel > 0) {
    ship.thrusting = true;
    ship.thrustX = tv.x;
    ship.thrustY = tv.y;
    ship.vx += tv.x * SHIP.ACCEL * dt;
    ship.vy += tv.y * SHIP.ACCEL * dt;
    ship.fuel = Math.max(0, ship.fuel - SHIP.FUEL_DRAIN * drainScale * dt);
    /* 平滑转向推力方向 */
    const target = Math.atan2(tv.y, tv.x);
    ship.angle += angleDelta(ship.angle, target) * Math.min(1, dt * 10);
  } else {
    ship.fuel = Math.max(0, ship.fuel - SHIP.IDLE_DRAIN * dt);
  }

  /* 轻微阻尼 + 极速限制 */
  const damp = Math.max(0, 1 - SHIP.DRAG * dt);
  ship.vx *= damp;
  ship.vy *= damp;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.MAX_SPEED) {
    ship.vx = (ship.vx / speed) * SHIP.MAX_SPEED;
    ship.vy = (ship.vy / speed) * SHIP.MAX_SPEED;
  }

  ship.x = clamp(ship.x + ship.vx * dt, 40, WORLD_W - 40);
  ship.y = clamp(ship.y + ship.vy * dt, 40, WORLD_H - 40);
  if (ship.x <= 40 || ship.x >= WORLD_W - 40) ship.vx *= -0.4;
  if (ship.y <= 40 || ship.y >= WORLD_H - 40) ship.vy *= -0.4;

  /* 尾焰与拖尾 */
  ship.flame = lerp(ship.flame, ship.thrusting ? 1 : 0, Math.min(1, dt * 12));
  if (ship.thrusting) {
    const bx = ship.x - Math.cos(ship.angle) * 16;
    const by = ship.y - Math.sin(ship.angle) * 16;
    ship.trail.push({ x: bx, y: by, life: 0.5 });
  }
  for (let i = ship.trail.length - 1; i >= 0; i--) {
    ship.trail[i].life -= dt;
    if (ship.trail[i].life <= 0) ship.trail.splice(i, 1);
  }
  if (ship.invuln > 0) ship.invuln -= dt;
}

/* 绘制飞船：可辨识的箭镖剪影 + 座舱光点 + 推进尾焰。 */
function drawShip(ctx, ship, cam) {
  const sx = ship.x - cam.x;
  const sy = ship.y - cam.y;

  /* 拖尾 */
  for (const p of ship.trail) {
    const px = p.x - cam.x;
    const py = p.y - cam.y;
    ctx.globalAlpha = (p.life / 0.5) * 0.5;
    ctx.fillStyle = '#ffb454';
    ctx.beginPath();
    ctx.arc(px, py, 3.5 * (p.life / 0.5) + 1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  /* 飞船下方柔光 */
  const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, 34);
  glow.addColorStop(0, 'rgba(127, 212, 255, 0.18)');
  glow.addColorStop(1, 'rgba(127, 212, 255, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(sx, sy, 34, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.angle);
  /* 受击无敌时闪烁 */
  if (ship.invuln > 0 && Math.floor(ship.invuln * 12) % 2 === 0) {
    ctx.globalAlpha = 0.35;
  }

  /* 尾焰 */
  if (ship.flame > 0.05) {
    const fl = 16 + ship.flame * 20 + Math.random() * 5;
    const fg = ctx.createLinearGradient(-14, 0, -14 - fl, 0);
    fg.addColorStop(0, 'rgba(255, 220, 120, 0.95)');
    fg.addColorStop(0.5, 'rgba(255, 140, 50, 0.8)');
    fg.addColorStop(1, 'rgba(255, 80, 20, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-12, -5);
    ctx.lineTo(-14 - fl, 0);
    ctx.lineTo(-12, 5);
    ctx.closePath();
    ctx.fill();
  }

  /* 船体：箭镖形剪影 */
  const hull = ctx.createLinearGradient(0, -12, 0, 12);
  hull.addColorStop(0, '#dfeefc');
  hull.addColorStop(0.5, '#9db8cc');
  hull.addColorStop(1, '#5d7a92');
  ctx.fillStyle = hull;
  ctx.strokeStyle = '#2c4256';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(20, 0);     /* 舰首 */
  ctx.lineTo(-8, -13);    /* 左翼 */
  ctx.lineTo(-13, -6);
  ctx.lineTo(-9, 0);      /* 尾部缺口 */
  ctx.lineTo(-13, 6);
  ctx.lineTo(-8, 13);     /* 右翼 */
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  /* 座舱光点 + 舷侧条纹 */
  ctx.fillStyle = '#7fe8ff';
  ctx.beginPath();
  ctx.arc(8, 0, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 180, 84, 0.9)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-6, -8);
  ctx.lineTo(4, -8);
  ctx.moveTo(-6, 8);
  ctx.lineTo(4, 8);
  ctx.stroke();

  ctx.restore();
  ctx.globalAlpha = 1;
}
