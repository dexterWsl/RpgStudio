'use strict';
// 通用引擎只按约定转发 <gameRoot>/js/rpgstudio/local-api.cjs，不认识任何具体业务。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { createStudio } = require('../handler.js');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-local-api-'));
  const game = path.join(dir, 'game');
  const apiDir = path.join(game, 'js', 'rpgstudio');
  fs.mkdirSync(apiDir, { recursive: true });
  const apiFile = path.join(apiDir, 'local-api.cjs');
  fs.writeFileSync(apiFile, [
    "'use strict';",
    'module.exports = async (action, req) => {',
    "  if (action === 'echo') return { status: 200, body: { method: req.method, query: req.query || {}, body: req.body || null, hasRoot: !!req.gameRoot } };",
    "  if (action === 'teapot') return { status: 418, body: { error: 'teapot' } };",
    "  return { status: 404, body: { error: 'unknown action' } };",
    '};',
  ].join('\n'), 'utf8');

  const studio = createStudio({ gameDir: game });
  const server = http.createServer((req, res) => studio.handle(req, res));
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = 'http://127.0.0.1:' + server.address().port + '/api/studio/local-api/';
    let res = await fetch(base + 'echo?x=1');
    assert.equal(res.status, 200);
    let data = await res.json();
    assert.equal(data.method, 'GET');
    assert.equal(data.query.x, '1');
    assert.equal(data.hasRoot, true);
    res = await fetch(base + 'echo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ a: 1 }) });
    assert.equal(res.status, 200);
    data = await res.json();
    assert.equal(data.method, 'POST');
    assert.deepEqual(data.body, { a: 1 });
    res = await fetch(base + 'teapot');
    assert.equal(res.status, 418);
    assert.deepEqual(await res.json(), { error: 'teapot' });
    res = await fetch(base + 'missing');
    assert.equal(res.status, 404);
    res = await fetch(base + '../probe');
    assert.equal(res.status, 400);
    fs.rmSync(apiFile, { force: true });
    res = await fetch(base + 'echo');
    assert.equal(res.status, 400, '没有工程本地接口时应明确报错');
    console.log('通用工程本地接口转发（GET / POST / 自定义状态 / 缺文件 / 非法动作名）：通过');
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
