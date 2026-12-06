'use strict';
/* asteroids.js — 小行星带：漂移的岩石、碰撞与船体损伤。
   岩石位置与形状由 seeded RNG 生成，每次打开都一样。 */

const Asteroids = {
  rocks: [],

  /* 在指定矩形带状区域内生成 count 颗岩石。 */
  init: function (x0, y0, x1, y1, count, seed) {
    const rng = mulberry32(seed || 909);
    this.rocks = [];
    for (let i = 0; i < count; i++) {
      const verts = [];
      const nv = 7 + Math.floor(rng() * 4);
      for (let v = 0; v < nv; v++) {
        verts.push(0.72 + rng() * 0.5);
      }
      this.rocks.push({
        x: x0 + rng() * (x1 - x0),
        y: y0 + rng() * (y1 - y0),
        r: 8 + rng() * 18,
        vx: (rng() - 0.5) * 14,
        vy: (rng() - 0.5) * 14,
        rot: rng() * Math.PI * 2,
        vr: (rng() - 0.5) * 0.5,
        verts: verts,
        shade: 90 + Math.floor(rng() * 60),
      });
    }
  },

  update: function (dt) {
    for (const rock of this.rocks) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.rot += rock.vr * dt;
      /* 岩石在带内缓慢回弹，不飞出星系 */
      if (rock.x < 3400 || rock.x > 5000) rock.vx *= -1;
      if (rock.y < 1400 || rock.y > 2600) rock.vy *= -1;
    }
  },

  draw: function (ctx, cam) {
    for (const rock of this.rocks) {
      const sx = rock.x - cam.x;
      const sy = rock.y - cam.y;
      if (sx < -40 || sx > 1320 || sy < -40 || sy > 760) continue;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(rock.rot);
      ctx.fillStyle = 'rgb(' + rock.shade + ', ' + (rock.shade - 8) + ', ' + (rock.shade - 18) + ')';
      ctx.strokeStyle = 'rgba(200, 205, 215, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < rock.verts.length; i++) {
        const a = (i / rock.verts.length) * Math.PI * 2;
        const rr = rock.r * rock.verts[i];
        if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  },

  /* 飞船撞上岩石时返回撞到的岩石，否则 null。 */
  checkCollision: function (ship) {
    for (const rock of this.rocks) {
      const d = dist(ship.x, ship.y, rock.x, rock.y);
      if (d < rock.r + 14) return rock;
    }
    return null;
  },
};
