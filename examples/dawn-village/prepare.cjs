'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createGame, engineInfo, findRpgMakerMZ } = require('../../app/studio/core/blank.js');
const launcher = require('../../app/studio/core/launcher.js');
const stage = require('../../app/studio/core/stage.js');
const quests = require('../../app/studio/core/quests.js');
const shop = require('../../app/studio/core/shop.js');
const mapEnemies = require('../../app/studio/core/map-enemies.js');
const layeredPortrait = require('../../app/studio/core/layered-portrait.js');
const animatedPortrait = require('../../app/studio/core/animated-portrait.js');
const { installRuntimePlugin } = require('../../app/studio/core/runtime-plugin.js');

const title = '晨曦村勇者启程录';

// 仅依赖用户本机已授权的原版 RPG Maker MZ（newdata）基础运行时与室外 RTP 素材，不随仓库分发任何 RTP 原始文件
const required = [
  'img/characters/Actor1.png',
  'img/characters/People1.png',
  'img/system/Balloon.png',
  'audio/se/Door2.ogg',
  'audio/se/Thunder9.ogg',
  ...['Outside_A1', 'Outside_A2', 'Outside_A4', 'Outside_B', 'Outside_C']
    .map(name => `img/tilesets/${name}.png`),
];

const optional = [
  'Window', 'ButtonSet', 'IconSet', 'GameOver', 'Shadow1', 'Shadow2',
  'States', 'Weapons1', 'Weapons2', 'Weapons3',
].map(name => `img/system/${name}.png`);

function resolveEngineDir(engineDir) {
  if (engineDir && String(engineDir).trim()) return String(engineDir).trim().replace(/^["']|["']$/g, '');
  const autoFound = findRpgMakerMZ();
  return autoFound[0] || '';
}

function inspectSource(engineDir) {
  const candidate = resolveEngineDir(engineDir);
  if (!candidate) {
    return {
      ok: false,
      error: '请传入本机已授权的 RPG Maker MZ newdata 目录，例如：node examples/dawn-village/prepare.cjs "C:/Program Files (x86)/Steam/steamapps/common/RPG Maker MZ/newdata"',
    };
  }
  const engine = engineInfo(candidate);
  if (!engine.ok) return engine;
  const missing = required.filter(file => {
    try {
      const stat = fs.statSync(path.join(engine.dir, file));
      return !stat.isFile() || stat.size === 0;
    } catch {
      return true;
    }
  });
  return missing.length
    ? { ok: false, error: '新手村示例需要带原版室外素材的 RPG Maker MZ 工程（newdata）。缺少：' + missing.join('、') }
    : engine;
}

function prepare(engineDir, destination) {
  const engine = inspectSource(engineDir);
  if (!engine.ok) throw new Error(engine.error);

  const { dir } = createGame(destination, { title, hero: '亚伦', engineDir: engine.dir, copyAssets: false });

  for (const file of [...required, ...optional.filter(f => fs.existsSync(path.join(engine.dir, f)))]) {
    const destFile = path.join(dir, file);
    fs.mkdirSync(path.dirname(destFile), { recursive: true });
    fs.copyFileSync(path.join(engine.dir, file), destFile);
  }
  if (fs.existsSync(path.join(engine.dir, 'icon/icon.png'))) {
    fs.mkdirSync(path.join(dir, 'icon'), { recursive: true });
    fs.copyFileSync(path.join(engine.dir, 'icon/icon.png'), path.join(dir, 'icon/icon.png'));
  }

  const systemPath = path.join(dir, 'data/System.json');
  const engineSystem = JSON.parse(fs.readFileSync(systemPath, 'utf8'));

  for (const folder of ['data', 'img', 'audio']) {
    const srcFolder = path.join(__dirname, folder);
    if (fs.existsSync(srcFolder)) {
      fs.cpSync(srcFolder, path.join(dir, folder), { recursive: true });
    }
  }

  const system = JSON.parse(fs.readFileSync(systemPath, 'utf8'));
  system.advanced.gameId = engineSystem.advanced.gameId;
  system.versionId = engineSystem.versionId;
  for (const key of ['mainFontFilename', 'numberFontFilename']) {
    const available = [system.advanced[key], engineSystem.advanced[key]];
    system.advanced[key] = available.find(name => name && fs.existsSync(path.join(dir, 'fonts', name))) || '';
  }
  fs.writeFileSync(systemPath, JSON.stringify(system, null, 2) + '\n', 'utf8');

  const backups = path.join(dir, 'backups/studio');
  stage.ensure(dir, backups);
  for (const plugin of [layeredPortrait, animatedPortrait, quests, shop, mapEnemies]) {
    installRuntimePlugin(dir, backups, {
      entry: plugin.ENTRY,
      source: plugin.SOURCE,
      backupPrefix: plugin.ENTRY.name,
    });
  }
  launcher.write(dir, { title, nodePath: launcher.localNode() });
  fs.rmSync(path.join(dir, 'backups'), { recursive: true, force: true });
  return dir;
}

module.exports = { title, required, inspectSource, prepare };

if (require.main === module) {
  try {
    const [engineDir, dest] = process.argv.slice(2);
    const outDir = dest
      ? path.resolve(dest)
      : path.resolve(__dirname, '../../data/examples/dawn-village');
    const dir = prepare(engineDir, outDir);
    console.log('《晨曦村勇者启程录》可运行工程已生成：' + dir);
    console.log('可直接双击该目录内的「开始游戏.cmd」试玩，或在 rpgStudio「工程 -> 导入本机文件夹」中选中该目录编辑。');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
