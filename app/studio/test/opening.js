'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const stage = require('../core/stage.js');
const { END, blankPage } = require('../lib/util.js');
const { createStudio } = require('../handler.js');
const { blankData } = require('../core/blank.js');

async function test() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-opening-'));
  const game = path.join(dir, 'game');
  fs.mkdirSync(path.join(game, 'data'), { recursive: true });
  fs.mkdirSync(path.join(game, 'js'), { recursive: true });
  const files = blankData({ title: '开场测试', fonts: {}, hero: '林默' });
  const imported = blankPage();
  imported.trigger = 3;
  imported.list.unshift({ code: 230, indent: 0, parameters: [30] });
  files['Map001.json'].events[1] = { id: 1, name: '原有开场', x: 1, y: 1, note: '', pages: [imported] };
  files['MapInfos.json'][2] = { ...files['MapInfos.json'][1], id: 2, name: '接管地图' };
  files['Map002.json'] = { ...files['Map001.json'], events: [null] };
  files['System.json'].variables[1] = '主角名称';
  files['System.json'].variables[2] = '难度';
  for (const [name, data] of Object.entries(files)) fs.writeFileSync(path.join(game, 'data', name), JSON.stringify(data), 'utf8');
  fs.writeFileSync(path.join(game, 'js', 'plugins.js'), 'var $plugins = [];\n', 'utf8');
  const studio = createStudio({ gameDir: game, backupsDir: path.join(dir, 'backups') });
  const server = http.createServer((req, res) => studio.handle(req, res));
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = 'http://127.0.0.1:' + server.address().port + '/api/studio/';
    let projectKey;
    async function api(route, body, status = 200) {
      const headers = projectKey ? { 'x-studio-project': projectKey } : {};
      const res = await fetch(base + route, body == null ? { headers } : {
        method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body),
      });
      const value = await res.json();
      assert.equal(res.status, status, value.error);
      return value;
    }
    projectKey = (await api('project')).projectKey;
    const initial = await api('opening');
    assert.deepEqual(initial.existing, [{ map: 1, id: 1, name: '原有开场', page: 0 }]);
    const pages = [
      { id: 1, title: '改名', text: '#弹窗 请输入主角名称 | 默认 林默\n@请输入名称\n#变量 主角名称=@请输入名称\n#改名 主角=@请输入名称' },
      { id: 2, title: '难度设置', text: '#选项 普通 | 简单\n#1 #变量 难度 = 1\n#2 #变量 难度 = 0' },
      { id: 3, title: '演出', text: '#移动 主角 右1\n#气泡 ！ 主角\n#天气 雨' },
    ];
    const draft = { revision: initial.revision, enabled: true, stage: initial.stage, handoff: { map: 2, x: 2, y: 3, dir: 8 }, pages };
    const saved = (await api('opening/save', draft)).view;
    assert.equal(saved.enabled, true);
    assert.deepEqual(saved.pages[0], pages[0]);
    assert.equal(saved.existing[0].id, 1);
    const config = studio.project.sys().rpgStudioOpening;
    const map = studio.project.map(1), event = map.events[config.id], list = event.pages[0].list;
    assert.deepEqual(map.events[1], files['Map001.json'].events[1]);
    assert.equal(event.pages[0].trigger, 3);
    assert.equal(event.pages[1].conditions.selfSwitchValid, true);
    assert(list.some(c => stage.parseCmd(c)?.cmd === 'openingGuard'));
    assert(list.some(c => stage.parseCmd(c)?.cmd === 'popup'));
    assert.deepEqual(list.filter(c => c.code === 134).map(c => c.parameters[0]), [0, 1]);
    assert(list.some(c => c.code === 122 && c.parameters[4] === 'this.rpgStudioPopupValue("请输入名称")'));
    assert.deepEqual(list.findLast(c => c.code === 201).parameters, [0, 2, 2, 3, 8, 0]);
    assert(fs.existsSync(path.join(game, stage.PLUGIN_FILE)));
    await api('opening/save', draft, 400);
    const roundtrip = (await api('opening/save', { ...saved, enabled: true })).view;
    assert.equal(roundtrip.revision, saved.revision);
    const relocated = (await api('opening/save', { ...roundtrip, stage: roundtrip.handoff })).view;
    assert.equal(studio.project.map(1).events[config.id], null);
    assert.equal(studio.project.sys().startMapId, 2);
    await api('map/delete', { map: 2 }, 400);
    const disabled = (await api('opening/save', { revision: relocated.revision, enabled: false })).view;
    assert.equal(disabled.enabled, false);
    assert.equal(studio.project.sys().startMapId, 2);
    assert(!studio.project.sys().rpgStudioOpening);
    const T = studio.tools();
    const regular = T.merger.mergeList([END()], '#弹窗 请输入名称\n@音效 开场\n#变量 主角名称=@请输入名称').list;
    assert(regular.some(c => stage.parseCmd(c)?.cmd === 'bgm'));
  } finally {
    await new Promise(resolve => { server.closeAllConnections(); server.close(resolve); });
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test().then(() => console.log('游戏开场、弹窗、原有事件与往返保存通过')).catch(e => { console.error(e); process.exitCode = 1; });
