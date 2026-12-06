// main.ts — make.fun 参赛入口（ASTRA DRIFT · 深空测绘）。
//
// 作用：把 game/ 与 screenshots/（另附 README.md 与 LICENSE）复制到输出目录，
// 再用官方 kit 的 buildDossier 写出 /output/dossier.json。
//
// 运行：node main.ts（Node 22+，只用标准库）。
// 本地验证时用 MAKEFUN_OUTPUT_DIR 代替 /output，例如：
//   MAKEFUN_OUTPUT_DIR=/tmp/space-out node main.ts
//
// 注意：vendor/makefun-game.ts 必须原样取自官方 kit（已于 2026-12-06 从 kit 的 starter/vendor/
// 拷入，sha256 dc67187521b24025ff952f8c231485a6eb92d6d71d29edd2a08154ffb4376129，与 kit.json 一致，
// 未改动）。本脚本用动态 import 加载它：文件缺失时明确记录失败、跳过 dossier 步骤并以非零码
// 退出，绝不编造 vendor 文件内容。

import { cp, mkdir, readdir, stat, copyFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ENTRY_DIR: string = path.dirname(fileURLToPath(import.meta.url));
const OUTPUT_DIR: string = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const MAX_SCREENSHOT_BYTES = 256 * 1024;

type StepResult = { step: string; ok: boolean; detail: string };

async function pathExists(p: string): Promise<boolean> {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

/* 校验 game/ 与 screenshots/ 的最低完整性。 */
async function validateInputs(): Promise<StepResult[]> {
  const results: StepResult[] = [];
  const gameDir = path.join(ENTRY_DIR, 'game');
  const shotsDir = path.join(ENTRY_DIR, 'screenshots');

  const indexHtml = path.join(gameDir, 'index.html');
  if (await pathExists(indexHtml)) {
    results.push({ step: 'input:game/index.html', ok: true, detail: 'exists' });
  } else {
    results.push({ step: 'input:game/index.html', ok: false, detail: 'missing' });
  }

  if (!(await pathExists(shotsDir))) {
    results.push({ step: 'input:screenshots', ok: false, detail: 'directory missing' });
    return results;
  }
  const files = (await readdir(shotsDir)).filter((f) => /\.(png|jpe?g)$/i.test(f)).sort();
  if (files.length === 0) {
    results.push({ step: 'input:screenshots', ok: false, detail: 'no screenshots found' });
    return results;
  }
  for (const f of files) {
    const st = await stat(path.join(shotsDir, f));
    const ok = st.size <= MAX_SCREENSHOT_BYTES;
    results.push({
      step: 'input:screenshots/' + f,
      ok,
      detail: st.size + ' bytes (limit ' + MAX_SCREENSHOT_BYTES + ')',
    });
  }
  return results;
}

/* 把 game/、screenshots/、README.md、LICENSE 复制到输出目录。 */
async function copyOutputs(): Promise<StepResult[]> {
  const results: StepResult[] = [];
  await mkdir(OUTPUT_DIR, { recursive: true });
  for (const dir of ['game', 'screenshots']) {
    const src = path.join(ENTRY_DIR, dir);
    const dest = path.join(OUTPUT_DIR, dir);
    await cp(src, dest, { recursive: true });
    results.push({ step: 'copy:' + dir, ok: true, detail: src + ' -> ' + dest });
  }
  for (const file of ['README.md', 'LICENSE']) {
    const src = path.join(ENTRY_DIR, file);
    if (await pathExists(src)) {
      await copyFile(src, path.join(OUTPUT_DIR, file));
      results.push({ step: 'copy:' + file, ok: true, detail: src + ' -> ' + path.join(OUTPUT_DIR, file) });
    }
  }
  return results;
}

/* 校验输出目录内容与 game/index.html 的离线性（无外链引用）。 */
async function validateOutputs(): Promise<StepResult[]> {
  const results: StepResult[] = [];
  const outGame = path.join(OUTPUT_DIR, 'game');
  const outShots = path.join(OUTPUT_DIR, 'screenshots');
  for (const dir of [outGame, outShots]) {
    const ok = await pathExists(dir);
    results.push({ step: 'output:' + path.basename(dir), ok, detail: ok ? 'exists' : 'missing' });
  }
  // 离线检查：game/ 内所有文本文件不得引用外部 URL 或 CDN。
  const { readFile } = await import('node:fs/promises');
  const gameFiles = await readdir(outGame);
  let offlineOk = true;
  const offenders: string[] = [];
  for (const f of gameFiles) {
    if (!/\.(html|js)$/.test(f)) continue;
    const text = await readFile(path.join(outGame, f), 'utf8');
    if (/(https?:)?\/\/(?!www\.w3\.org)[a-z0-9.-]+\.[a-z]{2,}/i.test(text) || /cdn\./i.test(text)) {
      offlineOk = false;
      offenders.push(f);
    }
  }
  results.push({
    step: 'output:offline-check',
    ok: offlineOk,
    detail: offlineOk ? 'no external URLs in game files' : 'external URL found in: ' + offenders.join(', '),
  });
  return results;
}

async function main(): Promise<void> {
  const steps: StepResult[] = [];
  let dossierOk = false;

  steps.push(...(await validateInputs()));
  if (steps.some((s) => !s.ok)) {
    console.log(JSON.stringify({ ok: false, steps }, null, 2));
    process.exitCode = 2;
    return;
  }

  steps.push(...(await copyOutputs()));
  steps.push(...(await validateOutputs()));

  // dossier：动态导入官方 kit 的 buildDossier。vendor 文件缺失时如实记录并跳过。
  const vendorPath = path.join(ENTRY_DIR, 'vendor', 'makefun-game.ts');
  if (!existsSync(vendorPath)) {
    steps.push({
      step: 'dossier:buildDossier',
      ok: false,
      detail: 'vendor/makefun-game.ts missing (official kit not downloaded yet); dossier step skipped, nothing fabricated',
    });
    console.log(JSON.stringify({ ok: false, outputDir: OUTPUT_DIR, steps }, null, 2));
    console.error(
      'ERROR: vendor/makefun-game.ts is missing. Copy the official kit file in place and re-run to generate dossier.json.',
    );
    process.exitCode = 2;
    return;
  }

  try {
    // 官方 kit 的 buildDossier 签名是 buildDossier(dir, caps)，返回 canonical JSON 字节（Uint8Array），
    // 不是 { entryDir, outputDir } 对象；caps 取 kit starter（reference/gate.json）的数值。
    // 旧调用传错了参数形状（caps 为 undefined），导致 'Cannot read properties of undefined (reading text_max_bytes)'。
    const vendor = (await import('./vendor/makefun-game.ts')) as {
      buildDossier: (
        dir: string,
        caps: {
          text_max_bytes: number;
          screenshots: { max: number; max_bytes: number };
          game_max_files: number;
          game_max_bytes: number;
          game_path_max_bytes: number;
        },
      ) => Uint8Array;
    };
    const caps = {
      text_max_bytes: 163840,
      screenshots: { max: 4, max_bytes: 262144 },
      game_max_files: 993,
      game_max_bytes: 50331648,
      game_path_max_bytes: 1000,
    };
    const dossierBytes = vendor.buildDossier(OUTPUT_DIR, caps);
    const { writeFile } = await import('node:fs/promises');
    await writeFile(path.join(OUTPUT_DIR, 'dossier.json'), dossierBytes);
    dossierOk = true;
    steps.push({ step: 'dossier:buildDossier', ok: true, detail: 'dossier.json written (' + dossierBytes.length + ' bytes)' });
  } catch (err) {
    steps.push({
      step: 'dossier:buildDossier',
      ok: false,
      detail: 'buildDossier failed: ' + (err instanceof Error ? err.message : String(err)),
    });
  }

  const allOk = steps.every((s) => s.ok);
  console.log(JSON.stringify({ ok: allOk && dossierOk, outputDir: OUTPUT_DIR, steps }, null, 2));
  if (!allOk || !dossierOk) process.exitCode = 2;
}

await main();
