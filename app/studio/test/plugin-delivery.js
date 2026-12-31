'use strict';
// 新项目和 www/ 工程使用相同清单。覆盖原版后，脚本与登记列表必须一一对应。
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const vm = require('node:vm'), http = require('node:http');
const { blankData } = require('../core/blank');
const { createStudio } = require('../handler');
const market = require('../core/plugin-market');
const patch = require('../core/patch');
const config = require('../core/game-config');
const frames = require('../core/sprite-frames');

async function run(prefix) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rs-delivery-'));
  const gameDir = path.join(root, 'game'), game = path.join(gameDir, prefix);
  const baseline = path.join(root, 'base'), backups = path.join(root, 'backups');
  const index = path.join(game, 'js/plugins.js');
  const existing = { name: 'Other', status: true, parameters: { label: '保留' } };
  const original = 'var $plugins = [' + JSON.stringify(existing) + '];\n';
  let server;
  try {
    const data = blankData({ title: 'test', fonts: {} });
    const sys = data['System.json'];
    fs.mkdirSync(path.join(game, 'js'), { recursive: true });
    fs.mkdirSync(path.join(game, 'data'));
    fs.writeFileSync(index, original, 'utf8');
    for (const [k, v] of Object.entries(data)) fs.writeFileSync(path.join(game, 'data', k), JSON.stringify(v), 'utf8');
    patch.captureBaseline(baseline, gameDir);
    const clean = path.join(root, 'clean');
    fs.cpSync(gameDir, clean, { recursive: true });
    const ctx = { project: { gameRoot: () => game, imageSize: () => ({ w: 1536, h: 384 }) },
      workDataDir: () => '', backupsDir: () => backups };
    sys[config.KEY] = config.defaultConfig();
    sys[config.KEY].cursor.enabled = true;
    config.activate(ctx, sys);
    frames.setSheetFrames(ctx, sys, 'Hero', { frames: 8 });
    fs.writeFileSync(path.join(game, 'data/System.json'), JSON.stringify(sys), 'utf8');
    const entries = patch.buildExport(baseline, gameDir).entries;
    for (const plugin of [config, frames]) {
      const item = entries.find(e => e.name === prefix + plugin.PLUGIN_FILE);
      assert.equal(item?.data.toString(), market.sourceOf(plugin));
    }
    assert.equal(entries.filter(e => e.name === prefix + 'js/plugins.js').length, 1);
    const archive = path.join(root, 'changes.zip');
    fs.writeFileSync(archive, require('../core/zip').writeZip(entries));
    await patch.applyArchive(baseline, clean, archive, { backupsDir: backups });
    const restored = {};
    vm.runInNewContext(fs.readFileSync(path.join(clean, prefix, 'js/plugins.js'), 'utf8'), restored);
    for (const plugin of [config, frames]) {
      assert.equal(restored.$plugins.filter(p => p.name === plugin.ENTRY.name && p.status).length, 1);
      assert.equal(fs.readFileSync(path.join(clean, prefix, plugin.PLUGIN_FILE), 'utf8'), market.sourceOf(plugin));
    }
    const missing = path.join(game, config.PLUGIN_FILE);
    fs.unlinkSync(missing);
    assert.throws(() => patch.buildExport(baseline, gameDir), /RpgStudio_GameConfig\.js/);
    const registry = JSON.parse(fs.readFileSync(index, 'utf8').split('=')[1].replace(';', ''));
    ctx.project.plugins = () => registry;
    ctx.project.sys = () => sys;
    assert.equal(market.cards(ctx.project).find(c => c.id === config.ENTRY.name).issue, '缺少脚本');
    market.repair(ctx, config.ENTRY.name);
    assert.equal(fs.readFileSync(missing, 'utf8'), market.sourceOf(config));
    assert.deepEqual(registry[0], existing);

    const src = path.join(root, 'original');
    fs.mkdirSync(path.join(src, 'js'), { recursive: true });
    fs.writeFileSync(path.join(src, 'js/plugins.js'), original, 'utf8');
    const studio = createStudio({ gameDir: src, dataDir: path.join(game, 'data'), backupsDir: backups });
    server = http.createServer((req, res) => studio.handle(req, res));
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const url = 'http://127.0.0.1:' + server.address().port + '/play/main/';
    const sandbox = {};
    vm.runInNewContext(await (await fetch(url + 'js/plugins.js')).text(), sandbox);
    assert.equal(sandbox.$plugins[0].parameters.label, '保留');
    for (const plugin of [config, frames]) {
      assert.equal(sandbox.$plugins.filter(p => p.name === plugin.ENTRY.name && p.status).length, 1);
      assert.equal(await (await fetch(url + plugin.PLUGIN_FILE)).text(), market.sourceOf(plugin));
    }
    assert.equal(fs.readFileSync(path.join(src, 'js/plugins.js'), 'utf8'), original);
    assert.ok(!fs.existsSync(path.join(src, 'js/plugins')));
  } finally {
    server?.closeAllConnections();
    server?.close();
    fs.rmSync(root, { recursive: true, force: true });
  }
}
(async () => {
  assert.equal(new Set(market.library.map(p => p.id)).size, market.library.length);
  for (const { plugin, id } of market.library) {
    assert.equal(plugin.PLUGIN_FILE, 'js/plugins/' + id + '.js');
    assert.ok(market.sourceOf(plugin).length > 0);
  }
  await run('');
  await run('www/');
  console.log('插件清单、临时试玩、缺失检测与修复、两个目录结构下的增量交付通过');
})().catch(e => { console.error(e); process.exitCode = 1; });
