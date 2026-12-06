'use strict';
/* starfield.js — 程序化星空与星云背景。
   所有星星、星云斑块都由 seeded RNG 生成并画在 canvas 上，
   不加载任何图片文件。两层星星带视差，营造飞行纵深感。 */

const WORLD_W = 6000;
const WORLD_H = 4200;

const Starfield = {
  starsFar: [],
  starsNear: [],
  nebulae: [],

  /* 生成星空：远层 260 颗暗星，近层 130 颗亮星，5 团星云。 */
  init: function () {
    const rng = mulberry32(20261205);
    this.starsFar = [];
    this.starsNear = [];
    for (let i = 0; i < 260; i++) {
      this.starsFar.push({
        x: rng() * WORLD_W, y: rng() * WORLD_H,
        r: 0.5 + rng() * 1.0, tw: rng() * Math.PI * 2,
        c: rng() < 0.75 ? '#cfe4ff' : (rng() < 0.5 ? '#ffe9c4' : '#ffb3c8'),
      });
    }
    for (let i = 0; i < 130; i++) {
      this.starsNear.push({
        x: rng() * WORLD_W, y: rng() * WORLD_H,
        r: 1.0 + rng() * 1.6, tw: rng() * Math.PI * 2,
        c: rng() < 0.6 ? '#ffffff' : (rng() < 0.5 ? '#9fd8ff' : '#ffd9a0'),
      });
    }
    const nebColors = [
      ['rgba(64, 90, 180, 0.20)', 'rgba(64, 90, 180, 0)'],
      ['rgba(150, 70, 160, 0.16)', 'rgba(150, 70, 160, 0)'],
      ['rgba(40, 140, 130, 0.15)', 'rgba(40, 140, 130, 0)'],
      ['rgba(180, 90, 60, 0.13)', 'rgba(180, 90, 60, 0)'],
      ['rgba(90, 110, 200, 0.14)', 'rgba(90, 110, 200, 0)'],
    ];
    const nebSpots = [
      [900, 700, 900], [4800, 3300, 1000], [2500, 1500, 750],
      [5100, 800, 650], [1200, 3400, 800],
    ];
    this.nebulae = nebSpots.map(function (s, i) {
      return { x: s[0], y: s[1], r: s[2], colors: nebColors[i % nebColors.length] };
    });
  },

  /* 画背景：深空底色 -> 星云 -> 两层视差星星。cam 为相机左上角。 */
  draw: function (ctx, cam, time) {
    ctx.fillStyle = '#04060d';
    ctx.fillRect(0, 0, 1280, 720);

    for (const n of this.nebulae) {
      const sx = n.x - cam.x;
      const sy = n.y - cam.y;
      if (sx < -n.r || sx > 1280 + n.r || sy < -n.r || sy > 720 + n.r) continue;
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, n.r);
      g.addColorStop(0, n.colors[0]);
      g.addColorStop(1, n.colors[1]);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, n.r, 0, Math.PI * 2);
      ctx.fill();
    }

    this.drawLayer(ctx, cam, time, this.starsFar, 0.35);
    this.drawLayer(ctx, cam, time, this.starsNear, 0.6);
  },

  drawLayer: function (ctx, cam, time, stars, parallax) {
    for (const s of stars) {
      const sx = s.x * parallax - cam.x * parallax;
      const sy = s.y * parallax - cam.y * parallax;
      const wrapX = ((sx % 1280) + 1280) % 1280;
      const wrapY = ((sy % 720) + 720) % 720;
      const twinkle = 0.65 + 0.35 * Math.sin(time * 1.7 + s.tw);
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = s.c;
      ctx.beginPath();
      ctx.arc(wrapX, wrapY, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  },
};
