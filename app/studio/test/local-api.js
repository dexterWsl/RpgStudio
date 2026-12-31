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
    "  if (action === 'echo') return { status: 200, body: { method: req.method, query: req.query || {}, body: req.body || null, hasRoot: !!req.gameRoot, settingsFile: req.settingsFile } };",
    "  if (action === 'teapot') return { status: 418, body: { error: 'teapot' } };",
    "  return { status: 404, body: { error: 'unknown action' } };",
    '};',
  ].join('\n'), 'utf8');

  function fixture(folder) {
    fs.mkdirSync(path.join(folder,'data'), { recursive:true });
    fs.mkdirSync(path.join(folder,'js/rpgstudio'), { recursive:true });
    fs.writeFileSync(path.join(folder,'js/plugins.js'), 'var $plugins = [];', 'utf8');
    for (const [name, value] of Object.entries(require('../core/blank').blankData({title:'Test',fonts:{}}))) {
      fs.writeFileSync(path.join(folder,'data',name),JSON.stringify(value),'utf8');
    }
  }
  fixture(game);
  let current = game;
  const studio = createStudio({ gameDir: () => current });
  const server = http.createServer((req, res) => studio.handle(req, res));
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = 'http://127.0.0.1:' + server.address().port + '/api/studio/local-api/';
    const origin = new URL(base).origin;
    const loadPlayer = async () => {
      const src = await (await fetch(origin + '/play/main/js/plugins.js')).text();
      const window = { fetch };
      require('node:vm').runInNewContext(src, { window, location: new URL(origin + '/play/main/'), URL, Request, Headers });
      return window.fetch;
    };
    const request = await loadPlayer();
    assert.equal((await fetch(base + 'echo')).status, 409);
    let res = await request(base + 'echo?x=1');
    assert.equal(res.status, 200);
    let data = await res.json();
    assert.equal(data.method, 'GET');
    assert.equal(data.query.x, '1');
    assert.equal(data.hasRoot, true);
    assert.equal(data.settingsFile, path.join(game, 'save', 'rpgstudio.json'));
    assert.equal((await fetch(origin + '/play/main/js/rpgstudio/local-api.cjs')).status, 404);
    res = await request(base + 'echo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ a: 1 }) });
    assert.equal(res.status, 200);
    data = await res.json();
    assert.equal(data.method, 'POST');
    assert.deepEqual(data.body, { a: 1 });
    res = await request(base + 'teapot');
    assert.equal(res.status, 418);
    assert.deepEqual(await res.json(), { error: 'teapot' });
    res = await request(base + 'missing');
    assert.equal(res.status, 404);
    res = await request(base + 'invalid!');
    assert.equal(res.status, 400);
    const second = path.join(dir,'second');
    fixture(second);
    const received = path.join(second,'received');
    fs.writeFileSync(path.join(second,'js/rpgstudio/local-api.cjs'), "module.exports = () => { require('node:fs').writeFileSync(" + JSON.stringify(received) + ", 'B', 'utf8'); return {ok:true}; }", 'utf8');
    // 头部已核验、请求体尚未收齐时切换，旧页不能把内容发送到第二个工程。
    const key = (await (await fetch(origin + '/api/studio/project')).json()).projectKey;
    const interrupted = new Promise((resolve, reject) => {
      const req = http.request(base + 'echo', { method: 'POST', headers: {
        'content-type': 'application/json', 'x-studio-project': key,
      } }, res => { res.resume(); resolve(res.statusCode); });
      req.on('error', reject);
      server.once('request', incoming => incoming.once('data', () => {
        current = second;
        req.end('}');
      }));
      req.write('{');
    });
    assert.equal(await interrupted, 409);
    for (const method of ['GET', 'POST']) {
      const stale = await request(base + 'echo',{method});
      assert.equal(stale.status,409);
      assert.equal((await stale.json()).projectChanged,true);
    }
    assert.equal(fs.existsSync(received),false);
    assert.equal((await (await loadPlayer())(base + 'echo')).status,200);
    assert.equal(fs.readFileSync(received,'utf8'),'B');
    current = game;
    fs.rmSync(apiFile, { force: true });
    res = await request(base + 'echo');
    assert.equal(res.status, 400, '没有工程本地接口时应明确报错');
    console.log('通用工程本地接口转发（GET / POST / 自定义状态 / 缺文件 / 非法动作名）：通过');
  } finally {
    server.closeAllConnections();
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
