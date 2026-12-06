'use strict';
/* audio.js — 程序化音效：全部用 WebAudio 现場合成，
   不加载任何音频文件。首次用户操作后初始化；M 键静音。 */

const SoundFX = {
  ctx: null,
  master: null,
  muted: false,
  humOsc: null,
  humGain: null,

  ensure: function () {
    if (this.ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.25;
      this.master.connect(this.ctx.destination);
    } catch (e) {
      this.ctx = null;
    }
  },

  resume: function () {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  },

  tone: function (freq, dur, type, vol, slideTo) {
    if (!this.ctx || this.muted) return;
    try {
      const t0 = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
      g.gain.setValueAtTime(vol || 0.2, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch (e) { /* 音效失败不影响游戏 */ }
  },

  click: function () { this.tone(660, 0.06, 'square', 0.12); },
  scanStart: function () { this.tone(880, 0.12, 'sine', 0.18, 1320); },
  scanTick: function () { this.tone(1200, 0.05, 'sine', 0.10); },
  discovery: function () {
    this.tone(523, 0.16, 'sine', 0.22);
    setTimeout(() => this.tone(659, 0.16, 'sine', 0.22), 120);
    setTimeout(() => this.tone(784, 0.30, 'sine', 0.24), 240);
  },
  dock: function () { this.tone(220, 0.18, 'triangle', 0.25, 110); },
  pickup: function () { this.tone(740, 0.10, 'sine', 0.18, 1180); },
  hit: function () { this.tone(140, 0.25, 'sawtooth', 0.30, 55); },
  warning: function () { this.tone(330, 0.15, 'square', 0.12, 280); },

  /* 推进轰鸣：持续振荡器，随推力开关。 */
  setThrust: function (on) {
    if (!this.ctx || this.muted) {
      this.stopHum();
      return;
    }
    try {
      if (on && !this.humOsc) {
        this.humOsc = this.ctx.createOscillator();
        this.humGain = this.ctx.createGain();
        this.humOsc.type = 'sawtooth';
        this.humOsc.frequency.value = 55;
        this.humGain.gain.value = 0.0;
        this.humGain.gain.linearRampToValueAtTime(0.10, this.ctx.currentTime + 0.15);
        this.humOsc.connect(this.humGain);
        this.humGain.connect(this.master);
        this.humOsc.start();
      } else if (!on && this.humOsc) {
        this.stopHum();
      }
    } catch (e) { /* 忽略 */ }
  },

  stopHum: function () {
    if (this.humOsc) {
      try { this.humOsc.stop(); } catch (e) { /* 已停 */ }
      this.humOsc = null;
      this.humGain = null;
    }
  },
};
