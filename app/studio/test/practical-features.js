'use strict';
// node app/studio/test/practical-features.js
// 验证实用增强功能：
//   1. 地图多图层自定义备注名（POST map/layers、无损省略空字段、不打断未保存画布 hash、复制地图继承）
//   2. #图层 支持层号与图层备注名编译、跨图冲突提示、阅读大纲与预览提示自动带上图层备注名
//   3. 内置「▶ 预览」（GET/POST play）返回 sayTotal、dlgIndex、line、voice / voiceMissing 与 @音效 步骤
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { createStudio } = require('../handler.js');
const { blankData } = require('../core/blank.js');
const Effects = require('../core/map-effects.js');

async function test() {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-practical-'));
  const game = path.join(temp, 'game');
  const files = blankData({ title: '实用功能回归测试', fonts: {} });
  fs.mkdirSync(path.join(game, 'data'), { recursive: true });
  fs.mkdirSync(path.join(game, 'js'), { recursive: true });
  fs.mkdirSync(path.join(game, 'audio/se'), { recursive: true });
  fs.mkdirSync(path.join(game, 'audio/bgm'), { recursive: true });
  fs.writeFileSync(path.join(game, 'audio/se/林默_01.ogg'), Buffer.from('OggS'));
  fs.writeFileSync(path.join(game, 'audio/bgm/雨夜勘查.ogg'), Buffer.from('OggS'));
  for (const [name, data] of Object.entries(files)) {
    fs.writeFileSync(path.join(game, 'data', name), JSON.stringify(data), 'utf8');
  }
  fs.writeFileSync(path.join(game, 'js/plugins.js'), 'var $plugins = [\n];\n', 'utf8');

  const studio = createStudio({ projects: { dir: path.join(temp, 'projects') } });
  studio.registry.add({ gameDir: game, mode: 'inplace', addedAt: Date.now() - 1000 });
  const server = http.createServer((req, res) => studio.handle(req, res));
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}/api/studio/`;
    let key;
    async function api(route, body, status = 200) {
      const headers = key ? { 'x-studio-project': key } : {};
      const response = await fetch(base + route, body === undefined ? { headers } : {
        method: 'POST',
        headers: { ...headers, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      assert.equal(response.status, status, data.error);
      return data;
    }
    key = (await api('project')).projectKey;

    // 1. 默认未命名的地图不写 rpgStudioLayerNames，保持 100% 无损
    const m0 = await api('map?id=1');
    const t0 = await api('maptiles?id=1');
    assert.deepEqual(m0.layerNames, ['', '', '', '']);
    assert.deepEqual(t0.layerNames, ['', '', '', '']);
    assert.equal(Object.hasOwn(JSON.parse(fs.readFileSync(path.join(game, 'data/Map001.json'), 'utf8')), 'rpgStudioLayerNames'), false);

    // 2. 保存图层备注名：清理空白与非法字符，不改变画布 hash
    await api('map/layers', { map: 1, layerNames: ['只有三项'] }, 400);
    const savedLayers = await api('map/layers', {
      map: 1,
      layerNames: [' 墙体与地面 ', '护栏\n石柱', '雨夜水渍/血迹/机关', '   '],
    });
    assert.deepEqual(savedLayers.layerNames, ['墙体与地面', '护栏 石柱', '雨夜水渍/血迹/机关', '']);
    const t1 = await api('maptiles?id=1');
    assert.equal(t1.hash, t0.hash, '改图层备注名不应改变未保存画布的 hash');
    assert.deepEqual(t1.layerNames, ['墙体与地面', '护栏 石柱', '雨夜水渍/血迹/机关', '']);
    assert.equal(Effects.layerLabel(3, t1.layerNames), '第 3 层 · 雨夜水渍/血迹/机关');
    assert.equal(Effects.layerLabel(4, t1.layerNames), '第 4 层');

    // 复制地图继承图层备注名；清空全部备注名时自动删除字段
    const copy = await api('map/create', { name: '副本图', copyFrom: 1 });
    assert.deepEqual((await api('map?id=' + copy.id)).layerNames, ['墙体与地面', '护栏 石柱', '雨夜水渍/血迹/机关', '']);
    await api('map/layers', { map: copy.id, layerNames: ['', '', '', ''] });
    assert.equal(
      Object.hasOwn(JSON.parse(fs.readFileSync(path.join(game, `data/Map00${copy.id}.json`), 'utf8')), 'rpgStudioLayerNames'),
      false,
      '全部清空后应移除 rpgStudioLayerNames 字段'
    );

    // 3. 在地图 1 上新建事件，用图层备注名写 #图层，并测试 @音效、@配音 与预览定位索引
    const createdEv = await api('event/create', { map: 1, x: 3, y: 4, name: '灯塔勘查点' });
    const at = { type: 'map', map: 1, ev: createdEv.id, page: 0 };
    const scriptText = [
      '@音效 雨夜勘查',
      '#光源 主角 开',
      '#图层 雨夜水渍/血迹/机关 显示',
      '林默：地板缝隙里渗出了新鲜的雨水与血迹。@林默_01.ogg',
      '＋脚印一直延伸到储藏箱后面。',
      '#图层 护栏 隐藏',
      '林默：凶手一定还没离开灯塔！@林默_缺失语音.ogg',
      '@音效 雨夜勘查 结束',
    ].join('\n');
    const saveRes = await api('text', { at, text: scriptText });
    assert.equal(saveRes.unchanged, false);

    // 规范化回读后再原样保存必须 unchanged === true（无损往返）
    const evView = await api(`event?map=1&ev=${createdEv.id}`);
    const page0 = evView.pages[0];
    assert(page0.script.text.includes('#图层 3 显示'));
    assert(page0.script.text.includes('#图层 2 隐藏'));
    const roundtripRes = await api('text', { at, text: page0.script.text });
    assert.equal(roundtripRes.unchanged, true, '回读文本再次保存应 100% 无损');

    // 阅读大纲应自动附带当前地图的图层备注名
    const layerOutlines = page0.outline.filter(r => r.text && r.text.includes('地图第'));
    assert.equal(layerOutlines[0].text, '显示地图第 3 层「雨夜水渍/血迹/机关」');
    assert.equal(layerOutlines[1].text, '隐藏地图第 2 层「护栏 石柱」');

    // 跨地图同名不同层：无 map 参数时报错提示，有 map=1 时优先匹配当前地图
    await api('map/layers', { map: copy.id, layerNames: ['', '雨夜水渍/血迹/机关', '', ''] });
    const globalParse = await api('line/parse?text=' + encodeURIComponent('#图层 雨夜水渍/血迹/机关 显示'));
    assert(globalParse.error && globalParse.error.includes('不同地图对应不同层'));
    const scopedParse = await api('line/parse?map=1&text=' + encodeURIComponent('#图层 雨夜水渍/血迹/机关 显示'));
    assert.equal(scopedParse.error, undefined);
    assert.equal(scopedParse.items[0].layer, 3);

    // 4. 预览时间轴（GET play 与 POST play）：验证 sayTotal、dlgIndex、line、voiceMissing 与演出提示
    const tl = await api(`play?map=1&ev=${createdEv.id}&page=0`);
    assert.equal(tl.sayTotal, 2);
    const says = tl.steps.filter(s => s.t === 'say');
    assert.equal(says.length, 2);
    assert.equal(says[0].dlgIndex, 0);
    assert.equal(says[0].voice, '林默_01');
    assert.equal(says[0].voiceMissing, undefined);
    assert.deepEqual(says[0].lines, ['地板缝隙里渗出了新鲜的雨水与血迹。', '脚印一直延伸到储藏箱后面。']);
    assert.equal(says[1].dlgIndex, 1);
    assert.equal(says[1].voice, '林默_缺失语音');
    assert.equal(says[1].voiceMissing, true);

    // line 必须与阅读视图 outline 里的台词行一一对应
    const outlineSays = page0.outline.filter(r => r.kind === 'say');
    assert.equal(says[0].line, outlineSays[0].i);
    assert.equal(says[1].line, outlineSays[1].i);

    const notes = tl.steps.filter(s => s.t === 'note').map(s => s.text);
    assert(notes.includes('显示地图第 3 层「雨夜水渍/血迹/机关」'));
    assert(notes.includes('隐藏地图第 2 层「护栏 石柱」'));
    assert(tl.steps.some(s => s.t === 'sceneBgm' && s.name === '雨夜勘查' && !s.ending));
    assert(tl.steps.some(s => s.t === 'sceneBgm' && s.name === '雨夜勘查' && s.ending));

    // POST play（未保存编辑态预览）同样支持按当前地图图层名解析并返回 dlgIndex
    const liveTl = await api('play', {
      at,
      text: '#图层 雨夜水渍/血迹/机关 显示\n林默：先预览这一句未保存的推理。',
    });
    assert.equal(liveTl.sayTotal, 1);
    assert.equal(liveTl.steps.find(s => s.t === 'say').dlgIndex, 0);
    assert(liveTl.steps.some(s => s.t === 'note' && s.text === '显示地图第 3 层「雨夜水渍/血迹/机关」'));

    const checked = await api('check');
    assert.equal(checked.count, 0);
  } finally {
    server.close();
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

test().then(() => console.log('地图图层命名、#图层备注名编译、内置预览配音与行定位元数据测试全部通过')).catch(error => {
  console.error(error);
  process.exit(1);
});
