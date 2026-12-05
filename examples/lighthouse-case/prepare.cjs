'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createGame, engineInfo } = require('../../app/studio/core/blank.js');
const stage = require('../../app/studio/core/stage.js');
const mapEffects = require('../../app/studio/core/map-effects.js');
const games = require('../../app/studio/core/games.js');
const variableRules = require('../../app/studio/core/variable-rules.js');
const layeredPortrait = require('../../app/studio/core/layered-portrait.js');
const animatedPortrait = require('../../app/studio/core/animated-portrait.js');
const { installRuntimePlugin } = require('../../app/studio/core/runtime-plugin.js');

function prepare(engineDir, destination) {
  const engine = engineInfo(engineDir);
  if (!engine.ok) throw new Error(engine.error);
  const required = [
    'img/characters/Actor1.png',
    'img/characters/People1.png',
    'img/system/Balloon.png',
    'audio/se/Door2.ogg',
    'audio/se/Thunder9.ogg',
    ...['Inside_A2', 'Inside_A4', 'Inside_A5', 'Inside_B', 'Inside_C', 'SF_Outside_B']
      .map(name => `img/tilesets/${name}.png`),
  ];
  const missing = required.filter(file => !fs.existsSync(path.join(engine.dir, file)));
  if (missing.length) throw new Error('请使用带完整原版素材的 MZ newdata 目录。缺少 ' + missing.join('、'));

  const title = '海岬灯塔伪装案';
  const { dir } = createGame(destination, { title, engineDir: engine.dir, copyAssets: false });
  const optional = ['Window', 'ButtonSet', 'IconSet', 'GameOver', 'Shadow1']
    .map(name => `img/system/${name}.png`)
    .filter(file => fs.existsSync(path.join(engine.dir, file)));
  for (const file of [...required, ...optional]) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.copyFileSync(path.join(engine.dir, file), path.join(dir, file));
  }

  const systemPath = path.join(dir, 'data/System.json');
  const engineSystem = JSON.parse(fs.readFileSync(systemPath, 'utf8'));
  for (const folder of ['data', 'img', 'audio']) {
    fs.cpSync(path.join(__dirname, folder), path.join(dir, folder), { recursive: true });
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
  mapEffects.ensure(dir, backups);
  for (const plugin of [layeredPortrait, animatedPortrait, games, variableRules]) {
    installRuntimePlugin(dir, backups, { entry: plugin.ENTRY, source: plugin.SOURCE, backupPrefix: plugin.ENTRY.name });
  }
  fs.rmSync(path.join(dir, 'backups'), { recursive: true, force: true });
  console.log('灯塔工程已生成 ' + dir);
}

const [engineDir, dest] = process.argv.slice(2);
if (!engineDir) {
  console.error('用法  node examples/lighthouse-case/prepare.cjs <MZ 的 newdata 目录> [空的输出目录]');
  process.exitCode = 1;
} else {
  try {
    prepare(engineDir, dest || path.resolve(__dirname, '../../data/examples/lighthouse-case'));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
