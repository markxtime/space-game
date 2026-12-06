[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/markxtime/space-game/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/markxtime/space-game/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

# ASTRA DRIFT · 深空测绘

一款完整原创的 2D 太空探索游戏：你是 K-442 星域唯一的测绘员，驾驶勘测船，
在燃料有限、时间流逝的条件下，扫描六个天体、完成整幅星图。

桌面 Chrome 打开 `game/index.html` 即可离线游玩，零网络请求，
全部代码手写 vanilla JS + Canvas，不用任何外部库。

## 玩法

- **探索**：星域里有熔岩行星「熔炉」、冰原行星「霜原」、气态巨行星「云海」、
  废弃空间站「幽灵坞」、遗迹星「碑林」，以及你的母港「灯塔站」。
  飞近一个天体按 `E` 扫描，2.5 秒后揭晓它的秘密。
- **路线即决策**：燃料只有 100，推力一直在烧油，待机也在缓慢消耗。
  飞得太远就回不来——先去哪、要不要绕路捡漂流燃料罐、什么时候回站，
  每一步都要算账。
- **发现改变行动**：扫描「熔炉」能就地抽取地热燃料；「幽灵坞」的黑匣子
  让扫描仪范围 +40%；「碑林」的碑文带来遗物与数据。数据可以在灯塔站
  买推进升级（更省油）或修船体。
- **危险**：小行星带撞船掉船体，靠恒星太近会被辐射灼伤。
  船体归零，任务失败。
- **胜利**：六个天体全部测绘，星图 100%，按用时评级（S / A / B）。

## 操作

| 按键 / 鼠标 | 作用 |
| --- | --- |
| W A S D / 方向键 | 推进（有惯性漂移，松开后继续滑行） |
| 鼠标点击空白处 | 设定导航点，显示虚线航线与距离 |
| 鼠标点击按钮 | 扫描 / 停靠 / 离站 / 购买升级 |
| E | 开始扫描（需在扫描范围内） |
| F | 停靠灯塔站 / 离站 |
| 1 / 2（停靠时） | 买推进升级 / 修船体 |
| P | 暂停，R 重新开始，M 静音，Enter 开始 |

## 文件结构

```
main.ts            make.fun 入口：复制 game/ 与 screenshots/ 到输出目录并生成 dossier.json
game/
  index.html       页面壳：canvas + 脚本引入，无外部引用
  main.js          状态机、主循环、扫描/停靠/碰撞规则、截图场景预设
  ship.js          飞船物理（惯性、漂移、尾焰、拖尾）与绘制
  planets.js       六个天体 + 恒星的数据与程序化绘制
  starfield.js     星空与星云背景（视差、闪烁）
  asteroids.js     小行星带生成、漂移与碰撞检测
  discovery.js     发现内容、发现日志、奖励与胜利条件
  hud.js           顶部资源条、小地图、发现日志、按钮与覆盖画面
  input.js         键盘/鼠标输入
  audio.js         WebAudio 程序化音效（无音频文件）
  utils.js         数学、随机数与格式化工具
screenshots/      真实运行游戏截取的画面（见下）
vendor/           官方 kit 文件 makefun-game.ts 的位置（随 kit 提供）
```

## 本地运行

```bash
# 直接用浏览器打开（离线可玩）
open game/index.html        # macOS
# 或：python3 -m http.server --directory game 8000
```

截图场景（调试用，`?scene=` 只是用同一套游戏逻辑摆出真实状态）：

- `game/index.html?scene=cruise` —— 探索中：飞向熔炉
- `game/index.html?scene=scan` —— 扫描中：云海扫描 62%
- `game/index.html?scene=arrival` —— 抵达：刚完成霜原扫描
- `game/index.html`（无参数）—— 标题画面

## 提交入口

```bash
node main.ts
# 本地验证：MAKEFUN_OUTPUT_DIR=/tmp/space-out node main.ts
```

`main.ts` 只用 Node 标准库，把 `game/` 与 `screenshots/` 复制到输出目录，
再调用 `vendor/makefun-game.ts` 的 `buildDossier` 写出 `dossier.json`。
`vendor/` 目前为空（等官方 kit 到位后补入原文件），缺失时脚本会明确报错、
跳过 dossier 步骤，不会编造内容。

## 截图

`screenshots/` 里的 4 张图全部由 headless Chrome 真实运行游戏代码截取，
未经过编辑或合成：

- `01-cruise.png` —— 探索中（封面）
- `02-scan.png` —— 扫描云海进行中
- `03-arrival.png` —— 抵达霜原，发现横幅
- `04-title.png` —— 标题画面

## License

MIT，见 [LICENSE](LICENSE)。
