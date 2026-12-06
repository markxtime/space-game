'use strict';
/* discovery.js — 发现系统：扫描、发现日志、发现奖励与胜利条件。
   每次发现都会改变下一步行动：给燃料、给数据、给遗物、
   或升级扫描仪。六个天体全部测绘即完成星图。 */

const SURVEY_TARGET = 6;

const DISCOVERIES = {
  station: {
    title: '灯塔站',
    text: '补给站确认：燃料、船体修复与推进升级都在这里。',
    data: 5,
  },
  pyra: {
    title: '熔岩裂缝',
    text: '地热喷口！就地抽取 +25 燃料，可多飞一程。',
    data: 10, fuel: 25,
  },
  glacies: {
    title: '冰下海洋',
    text: '冰层之下是液态海洋，样本价值 +20 数据。',
    data: 20,
  },
  nimbus: {
    title: '风暴之眼',
    text: '捕获稀有气体样本，+25 数据。',
    data: 25,
  },
  derelict: {
    title: '黑匣子',
    text: '失联船员的最后航线。遗物 +1，扫描仪范围 +40%。',
    data: 15, artifacts: 1, scanner: true,
  },
  xeno: {
    title: '先行者碑文',
    text: '碑文译出：古老星图。遗物 +1，数据 +30。',
    data: 30, artifacts: 1,
  },
};

/* 往发现日志追加一条（带任务时钟时间戳）。 */
function addLog(state, text, kind) {
  state.log.unshift({ t: state.time, text: text, kind: kind || 'info' });
  if (state.log.length > 40) state.log.length = 40;
}

/* 完成一次扫描：发奖励、记日志、弹提示、更新星图进度。 */
function applyDiscovery(state, body) {
  const d = DISCOVERIES[body.id];
  if (!d) return;
  state.surveyed[body.id] = true;
  state.data += d.data || 0;
  if (d.fuel) state.ship.fuel = Math.min(100, state.ship.fuel + d.fuel);
  if (d.artifacts) state.artifacts += d.artifacts;
  if (d.scanner) state.scannerBoost = true;
  state.stats.scans++;

  addLog(state, '发现 · ' + d.title + '：' + d.text, 'discovery');
  showToast(state, '发现：' + d.title, d.text);
  SoundFX.discovery();

  if (surveyedCount(state) >= SURVEY_TARGET) {
    addLog(state, '星图完成 100%！六个天体全部测绘。', 'victory');
    state.victoryTimer = 1.6;
  }
}

function surveyedCount(state) {
  let n = 0;
  for (const b of BODIES) if (state.surveyed[b.id]) n++;
  return n;
}

/* 屏幕中央上方的大字提示，持续几秒后淡出。 */
function showToast(state, title, sub) {
  state.toast = { title: title, sub: sub || '', until: state.time + 4 };
}

/* 当前目标（写在日志面板底部，引导下一步行动）。
   灯塔站是母港不是探索目标：先指未扫描的行星/遗迹，
   只剩灯塔站时才提示回去完成最后一次扫描。 */
function currentObjective(state) {
  const n = surveyedCount(state);
  if (n >= SURVEY_TARGET) return '星图已完成，返回灯塔站。';
  if (state.ship.fuel < 25) return '燃料告急：返回灯塔站补给。';
  const next = BODIES.find(function (b) { return b.id !== 'station' && !state.surveyed[b.id]; })
    || BODIES.find(function (b) { return !state.surveyed[b.id]; });
  return '前往 ' + next.name + '（' + next.en + '）扫描。';
}
