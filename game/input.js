'use strict';
/* input.js — 键盘与鼠标输入。
   WASD/方向键推进，E 扫描，F 停靠，P 暂停，R 重开，M 静音，
   数字键在停靠时购买升级；鼠标点击设导航点或点界面按钮。 */

function createInput(canvas) {
  const input = {
    keys: Object.create(null),
    queued: Object.create(null), /* 本帧内按过又松开的键（极快点按也不会丢） */
    mouseX: 0, mouseY: 0,
    click: null, /* {x, y} 本帧待处理的点击（canvas 内坐标） */
  };

  window.addEventListener('keydown', function (e) {
    input.keys[e.code] = true;
    if (!e.repeat) input.queued[e.code] = true;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
  });
  window.addEventListener('keyup', function (e) {
    input.keys[e.code] = false;
  });
  window.addEventListener('blur', function () {
    input.keys = Object.create(null);
  });

  function toCanvasCoords(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) * (canvas.width / r.width),
      y: (e.clientY - r.top) * (canvas.height / r.height),
    };
  }
  canvas.addEventListener('mousemove', function (e) {
    const p = toCanvasCoords(e);
    input.mouseX = p.x;
    input.mouseY = p.y;
  });
  canvas.addEventListener('click', function (e) {
    input.click = toCanvasCoords(e);
    SoundFX.ensure();
    SoundFX.resume();
  });
  return input;
}

function keyDown(input, code) {
  return !!input.keys[code];
}

/* 任意方向键/WASD 组合成归一化的推力向量。 */
function thrustVector(input) {
  let x = 0, y = 0;
  if (keyDown(input, 'KeyW') || keyDown(input, 'ArrowUp')) y -= 1;
  if (keyDown(input, 'KeyS') || keyDown(input, 'ArrowDown')) y += 1;
  if (keyDown(input, 'KeyA') || keyDown(input, 'ArrowLeft')) x -= 1;
  if (keyDown(input, 'KeyD') || keyDown(input, 'ArrowRight')) x += 1;
  if (x !== 0 && y !== 0) {
    const inv = 1 / Math.hypot(x, y);
    x *= inv;
    y *= inv;
  }
  return { x: x, y: y };
}

/* 本帧刚按下的单次按键（边沿触发，避免按住重复执行）。
   极快点按（按下松开落在同一帧内）靠 queued 兜底，不丢事件。 */
function makeEdgeTracker(input) {
  const prev = Object.create(null);
  return function pressed(code) {
    const now = !!input.keys[code] || !!input.queued[code];
    const hit = now && !prev[code];
    prev[code] = now;
    if (hit) input.queued[code] = false;
    return hit;
  };
}
