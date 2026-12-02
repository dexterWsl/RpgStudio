'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { createStudio } = require('../handler.js');
const { blankData } = require('../core/blank.js');
const Layouts = require('../core/map-layouts.js');

async function test() {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-map-layouts-'));
  const game = path.join(temp, 'working');
  const dir = path.join(game, 'data');
  fs.mkdirSync(dir, { recursive: true });
  for (const [name, doc] of Object.entries(blankData({ title: '地图模板', fonts: {} }))) {
    fs.writeFileSync(path.join(dir, name), JSON.stringify(doc), 'utf8');
  }
  const studio = createStudio({ projects: { dir: path.join(temp, 'projects') } });
  const server = http.createServer((req, res) => studio.handle(req, res));
  studio.registry.add({ gameDir: game, mode: 'inplace' });
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}/api/studio/`;
    let key;
    async function api(route, body, status = 200) {
      const headers = key ? { 'x-studio-project': key } : {};
      const response = await fetch(base + route, body === undefined ? { headers } : {
        method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body),
      });
      const data = await response.json();
      assert.equal(response.status, status, data.error || response.status);
      return data;
    }
    key = (await api('project')).projectKey;
    const list = await api('map/layouts');
    assert.deepEqual(list.layouts.map(item => item.id), ['stroke', 'sokoban']);
    const stroke = await api('map/layout', { kind: 'stroke', name: '笔画房', parentId: 0 });
    assert.equal(stroke.imported, true);
    const tiles = await api('maptiles?id=' + stroke.id);
    assert.equal(tiles.width, 9);
    assert.equal(tiles.height, 5);
    assert.equal(tiles.data[1 * 9 + 1], Layouts.tiles.start);
    assert.equal(tiles.data[3 * 9 + 1], Layouts.tiles.goal);
    assert.equal(tiles.tileset.flags[Layouts.tiles.wall], 0x0f);
    assert.equal(tiles.missing.length, 0);
    const again = await api('map/layout', { kind: 'sokoban', name: '箱子房', parentId: 0 });
    assert.equal(again.imported, false);
    assert.equal(again.tilesetId, stroke.tilesetId);
    const box = await api('maptiles?id=' + again.id);
    assert.equal(box.data[2 * box.width + 2], Layouts.tiles.box);
    assert.equal(box.data[3 * box.width + 2], Layouts.tiles.plate);
    const info = await api('map?id=' + again.id);
    assert.match(info.note, /箱子位置 2,2 3,2/);
    await api('map/layout', { kind: 'nope', name: '没有', parentId: 0 }, 400);
    console.log('地图模板：缺图块才导入，第二次沿用同一套图块');
  } finally {
    server.close();
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

test().catch(error => { console.error(error); process.exit(1); });
