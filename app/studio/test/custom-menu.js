'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { createStudio } = require('../handler.js');
const { blankData } = require('../core/blank.js');
const CustomMenu = require('../core/custom-menu.js');
const Patch = require('../core/patch.js');
const Stage = require('../core/stage.js');

async function test() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-custom-menu-'));
  const game = path.join(dir, 'game'), baseline = path.join(dir, 'baseline');
  const data = path.join(game, 'data'), plugins = path.join(game, 'js', 'plugins.js');
  const engine = path.join(game, 'js', 'rmmz_core.js');
  fs.mkdirSync(data, { recursive: true });
  fs.mkdirSync(path.dirname(plugins), { recursive: true });
  const files = blankData({ title: '自定义界面测试', fonts: {}, hero: '林默' });
  files['System.json'].variables[1] = '线索进度';
  files['System.json'].switches[1] = '调查过井口';
  for (const [name, value] of Object.entries(files)) fs.writeFileSync(path.join(data, name), JSON.stringify(value), 'utf8');
  const engineSource = 'Utils.RPGMAKER_VERSION = "1.9.0";\n';
  fs.writeFileSync(engine, engineSource, 'utf8');
  fs.writeFileSync(plugins, 'var $plugins = [];\n', 'utf8');
  Patch.captureBaseline(baseline, game);

  const studio = createStudio({ gameDir: game, backupsDir: path.join(dir, 'backups') });
  const server = http.createServer((req, res) => studio.handle(req, res));
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = 'http://127.0.0.1:' + server.address().port;
    let projectKey;
    async function api(route, body, status = 200) {
      const headers = projectKey ? { 'x-studio-project': projectKey } : {};
      const res = await fetch(base + '/api/studio/' + route, body == null ? { headers } : {
        method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body),
      });
      const result = await res.json();
      assert.equal(res.status, status, result.error);
      return result;
    }
    projectKey = (await api('project')).projectKey;
    const route = 'plugin/custom-menu';
    const { profile, revision } = await api(route);
    assert.equal(profile.enabled, false);
    assert.equal(profile.pages[0].widgets.length, 8);
    assert(!studio.project.sys()[CustomMenu.KEY]);

    const button = (id, text, action) => ({ id, type: 'button', text, action, x: 12, y: 12, w: 85, h: 36 });
    const source = '#开关 调查过井口 开\n#变量 线索进度 +1';
    const mapScript = '■ 如果 变量 线索进度 >= 1\n#移动 主角 右1\n■ 条件结束';
    profile.pages[0].widgets.push(button('journal', '调查笔记', { kind: 'page', target: 'clues' }));
    profile.pages.push({ id: 'clues', title: '线索', color: '#112233', widgets: [
      button('mark', '标记', { kind: 'script', text: source, list: [{ code: 355, parameters: ['意外的脚本'] }] }),
      button('replay', '复盘', { kind: 'script', text: mapScript }),
      { id: 'count', type: 'label', text: '已发现 {值} / 5', variable: 1, x: 30, y: 55, w: 240, h: 30 },
      { id: 'entries', type: 'list', x: 30, y: 100, w: 450, h: 200, entries: [{ text: '井口', detail: '护栏被锯断。', condition: { kind: 'switch', id: 1, on: true } }] },
    ] });
    const draft = { ...profile, revision, enabled: true };
    const saved = await api(route, draft);
    const [mark, replay, count, entries] = saved.profile.pages[1].widgets;
    assert.equal(mark.action.mode, 'menu');
    assert.deepEqual(mark.action.list.map(c => c.code), [121, 122, 0]);
    assert.deepEqual(mark.action.list[1].parameters, [1, 1, 1, 0, 1]);
    assert.equal(replay.action.mode, 'map');
    assert(replay.action.list.some(c => Stage.parseCmd(c)?.cmd === 'act'));
    assert.equal(count.variable, 1);
    assert.deepEqual(entries.entries[0].condition, { kind: 'switch', id: 1, on: true });
    assert.deepEqual((await api(route)).profile, saved.profile);
    assert.equal((await api('plugins')).market.find(card => card.id === CustomMenu.ENTRY.name).enabled, true);
    assert(fs.existsSync(path.join(game, CustomMenu.PLUGIN_FILE)));
    assert(fs.existsSync(path.join(game, Stage.PLUGIN_FILE)));
    assert.equal(fs.readFileSync(engine, 'utf8'), engineSource);
    assert((await (await fetch(base + '/play/main/' + CustomMenu.PLUGIN_FILE)).text()).includes('Scene_StudioCustomMenu'));
    const exported = Patch.buildExport(baseline, game).entries.map(entry => entry.name);
    assert(exported.includes(CustomMenu.PLUGIN_FILE) && exported.includes('js/plugins.js') && exported.includes('data/System.json'));
    assert(!exported.includes('js/rmmz_core.js'));

    assert.match((await api(route, draft, 400)).error, /已在别处更新/);
    const bad = structuredClone({ ...saved.profile, revision: saved.revision });
    bad.pages[1].widgets[0].action.text = '#变量 线索进度 +1\n#气泡 ！ 本事件';
    assert.match((await api(route, bad, 400)).error, /线索.*标记.*第 2 行.*本事件/);
    assert.match((await api(route + '/check', { text: '#变量 99999 +1' }, 400)).error, /第 1 行.*变量/);
    assert.match((await api(route + '/check', { text: '#不存在：台词' }, 400)).error, /第 1 行.*写法/);
    assert.equal((await api(route + '/check', { text: '#选项 左 | 右\n#1 林默：往左。\n#2 林默：往右。' })).mode, 'map');
    const off = await api(route, { ...saved.profile, enabled: false, revision: saved.revision });
    assert.equal(off.profile.enabled, false);
    assert.match(fs.readFileSync(plugins, 'utf8'), /"name":"RpgStudio_CustomMenu","status":false/);
    assert.equal(off.profile.pages[1].widgets[0].action.text, source);
  } finally {
    await new Promise(resolve => { server.closeAllConnections(); server.close(resolve); });
    if (path.dirname(path.resolve(dir)) === path.resolve(os.tmpdir())) fs.rmSync(dir, { recursive: true, force: true });
  }
}

test().then(() => console.log('自定义界面的配置、动作编译、依赖安装、启停和导出通过')).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
