'use strict';
// node app/studio/test/card-duel.js
// 牌局·弱点：纯规则、配置校验、插件保存/停用、事件写法、插件安装与补丁导出。
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http'), vm = require('node:vm');
const CardDuel = require('../core/card-duel');
const rules = CardDuel.rules;
const { blankData } = require('../core/blank');
const { createStudio } = require('../handler');
const patch = require('../core/patch');
const { listZip, writeZip } = require('../core/zip');

function duel(overrides = {}) {
  return {
    id: 1, name: '测试牌局', title: '测试牌桌', opponent: '对手', opening: '', winText: '', loseText: '', resultVariable: 0,
    maxFocus: 12, energy: 3, handSize: 3,
    cards: [
      { id: 'probe', name: '追问', cost: 1, pressure: 2, shield: 0, draw: 0, text: '干扰 +2' },
      { id: 'guard', name: '防护', cost: 1, pressure: 0, shield: 3, draw: 0, text: '护盾 +3' },
      { id: 'think', name: '思考', cost: 0, pressure: 0, shield: 0, draw: 1, text: '抽 1 张' },
    ],
    deck: ['probe', 'probe', 'guard', 'guard', 'think', 'think'],
    phases: [
      { label: '第一幕', portrait: 'portrait', line: '第一幕台词', threshold: 2, attack: 2, weakPoints: [{ label: '上', x: 50, y: 40 }] },
      { label: '第二幕', portrait: 'portrait2', line: '第二幕台词', threshold: 2, attack: 3, weakPoints: [{ label: '下', x: 50, y: 60 }] },
    ],
    ...overrides,
  };
}

async function run() {
  // ---------- 规则：无随机数的可重放小局 ----------
  const fixed = () => 0.5;
  const d = rules.makeDuel(duel(), { images: new Set(['portrait', 'portrait2']) });
  const s = rules.createDuelState(d, fixed);
  assert.equal(s.focus, 12); assert.equal(s.energy, 3); assert.equal(s.hand.length, 3);
  s.hand = ['probe', 'probe', 'guard']; s.deck = ['probe', 'guard', 'think'];
  const probe = s.hand.indexOf('probe');
  const got = rules.playCard(s, d, probe);
  assert.equal(got.ok, true); assert.equal(s.pressure, 2); assert.equal(s.revealed, true); assert.equal(s.energy, 2);
  assert.equal(rules.playCard(s, d, s.hand.indexOf('probe')).error, '弱点已经暴露，先把它击破');
  assert.equal(rules.breakWeakness(s, d).won, false); assert.equal(s.phase, 1); assert.equal(s.pressure, 0);
  assert.equal(rules.breakWeakness(s, d).error, '还没有看到弱点');
  // 第二幕的告示 -> 胜利，把结果写到状态上
  const probe2 = s.hand.indexOf('probe');
  assert.equal(rules.playCard(s, d, probe2).ok, true);
  assert.equal(rules.breakWeakness(s, d).won, true); assert.equal(rules.resultOf(s), 1);

  // 护盾、护盾清零、抽牌与洗牌
  const s2 = rules.createDuelState(d, fixed);
  s2.hand = ['guard', 'probe', 'think']; s2.deck = ['guard', 'think']; s2.discard = [];
  const g = s2.hand.indexOf('guard'); assert.equal(rules.playCard(s2, d, g).ok, true); assert.equal(s2.shield, 3);
  s2.hand = ['probe']; s2.deck = []; s2.discard = ['guard'];
  const turn = rules.endTurn(s2, d, fixed);
  assert.equal(turn.absorbed, 2); assert.equal(turn.damage, 0); assert.equal(s2.focus, 12); assert.equal(s2.shield, 0);
  assert.equal(s2.turn, 2); assert.ok(s2.hand.includes('guard')); // 弃牌堆重洗后抽到
  // 没有护盾时掉集中力，扣到 0 就输
  const s3 = rules.createDuelState(d, fixed);
  s3.hand = []; s3.focus = 2;
  assert.equal(rules.endTurn(s3, d, fixed).damage, 2); assert.equal(s3.status, 'lost'); assert.equal(rules.resultOf(s3), -1);
  assert.equal(rules.endTurn(s3, d, fixed), null);
  // 能量不足不扣牌
  const s4 = rules.createDuelState(d, fixed); s4.energy = 0; s4.hand = ['probe'];
  assert.equal(rules.playCard(s4, d, 0).error, '能量不足'); assert.equal(s4.hand.length, 1);

  // ---------- 校验 ----------
  const images = new Set(['portrait', 'portrait2']);
  assert.equal(rules.makeDuel(duel(), { images }).name, '测试牌局');
  assert.throws(() => rules.makeDuel(duel({ name: 'a,b' }), { images }), /不能有逗号/);
  assert.throws(() => rules.makeDuel(duel({ name: '1' }), { images }), /不能是纯数字/);
  assert.throws(() => rules.makeDuel(duel({ phases: [{ ...duel().phases[0], portrait: 'nope' }] }), { images }), /不在 img\/pictures/);
  assert.throws(() => rules.makeDuel(duel({ deck: ['probe', 'missing', 'guard'] }), { images }), /不存在/);
  assert.throws(() => rules.makeDuel(duel({ phases: [{ ...duel().phases[0], weakPoints: [{ label: 'x', x: 101, y: 0 }] }] }), { images }), /0～100/);
  assert.throws(() => rules.makeDuel(duel({ phases: [{ ...duel().phases[0], weakPoints: [] }] }), { images }), /至少要有 1 个弱点/);

  // ---------- MZ 入口：@command 必须走 PluginManager.registerCommand，并真的 push 牌局场景 ----------
  {
    const registered = {}, pushed = [], prepared = [];
    class Scene_Base { }
    function Game_Interpreter() { this.waited = 0; }
    Game_Interpreter.prototype.wait = function(n) { this.waited = n; };
    Game_Interpreter.prototype.pluginCommand = function() {};
    const sandbox = vm.createContext({
      Game_Interpreter, Scene_Base,
      PluginManager: { registerCommand(plugin, command, func) { registered[plugin + ':' + command] = func; } },
      SceneManager: { push(scene) { pushed.push(scene); }, prepareNextScene(data) { prepared.push(data); } },
      $dataSystem: { rpgStudioCardDuels: { enabled: true, duels: [rules.makeDuel(duel(), { images }) ] } },
      Graphics: { width: 1280, height: 720 },
    });
    vm.runInContext(fs.readFileSync(CardDuel.SOURCE, 'utf8'), sandbox, { filename: 'card-duel-runtime.js' });
    const entry = registered['RpgStudio_CardDuel:start'];
    assert.equal(typeof entry, 'function');
    const interpreter = new Game_Interpreter();
    entry.call(interpreter, { name: '测试牌局' });
    assert.equal(pushed.length, 1); assert.equal(pushed[0].name, 'Scene_CardDuel');
    assert.equal(prepared[0].name, '测试牌局'); assert.equal(interpreter.waited, 1);
  }

  // ---------- 临时工程：保存、启用、停用、事件指令、导出 ----------
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-cardduel-'));
  const dir = path.join(root, 'game'), baseline = path.join(root, 'base'), backups = path.join(root, 'backups');
  fs.mkdirSync(path.join(dir, 'data'), { recursive: true }); fs.mkdirSync(path.join(dir, 'js'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'img', 'pictures'), { recursive: true });
  const data = blankData({ title: '牌局测试', fonts: {} });
  data['System.json'].variables[1] = '牌局结果';
  data['System.json'].advanced.screenWidth = 1280;
  data['System.json'].advanced.screenHeight = 720;
  for (const [name, value] of Object.entries(data)) fs.writeFileSync(path.join(dir, 'data', name), JSON.stringify(value), 'utf8');
  fs.writeFileSync(path.join(dir, 'js/plugins.js'), 'var $plugins = [];\n', 'utf8');
  fs.writeFileSync(path.join(dir, 'img/pictures/portrait.png'), Buffer.from([137, 80, 78, 71]));
  fs.writeFileSync(path.join(dir, 'img/pictures/portrait2.png'), Buffer.from([137, 80, 78, 71]));
  patch.captureBaseline(baseline, dir);
  const studio = createStudio({ gameDir: dir, backupsDir: backups });
  const server = http.createServer((req, res) => studio.handle(req, res));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const base = 'http://127.0.0.1:' + server.address().port + '/api/studio/';
    const p = await (await fetch(base + 'project')).json();
    const call = async (route, body) => {
      const response = await fetch(base + route, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json', 'x-studio-project': p.projectKey }, body: JSON.stringify(body) });
      const result = await response.json();
      return { status: response.status, result };
    };
    const before = await call('plugin/card-duel');
    assert.equal(before.status, 200); assert.equal(before.result.enabled, false); assert.deepEqual(before.result.duels, []);
    assert(before.result.images.includes('portrait'));
    assert.deepEqual(before.result.screen, { width: 1280, height: 720 });
    assert.equal(before.result.variables.find(v => v.id === 1)?.name, '牌局结果');

    const sample = duel({ resultVariable: 1, name: '测试牌局' });
    let r = await call('plugin/card-duel', { enabled: true, duels: [sample] });
    assert.equal(r.status, 200, JSON.stringify(r.result)); assert.equal(r.result.enabled, true); assert.equal(r.result.duels[0].resultVariable, 1);
    assert.equal(fs.existsSync(path.join(dir, CardDuel.PLUGIN_FILE)), true);
    assert.equal(studio.project.plugins().filter(x => x.name === CardDuel.ENTRY.name && x.status !== false).length, 1);
    assert.ok(fs.readFileSync(path.join(dir, CardDuel.PLUGIN_FILE), 'utf8').includes('@command start'));
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'data/System.json'), 'utf8')).rpgStudioCardDuels.enabled, true);

    const after = await call('plugin/card-duel');
    assert.equal(after.result.enabled, true); assert.equal(after.result.active, true); assert.equal(after.result.issue, '');
    const market = await call('plugins');
    assert.equal(market.result.market.find(x => x.id === CardDuel.ENTRY.name).issue, '');
    assert.equal(market.result.market.find(x => x.id === CardDuel.ENTRY.name).enabled, true);
    const details = await call('plugin/details?id=' + CardDuel.ENTRY.name);
    const start = details.result.plugin.commands.find(c => c.id === 'start');
    assert(start); assert.equal(start.args.length, 1); assert.equal(start.args[0].key, 'name');
    const line = await call('line/parse?text=' + encodeURIComponent('#插件 RpgStudio_CardDuel start（测试牌局）'));
    assert.equal(line.status, 200); assert.equal(line.result.error, undefined);
    assert.equal(line.result.items[0].type, 'plugin'); assert.deepEqual(line.result.items[0].values, ['测试牌局']);

    const out = patch.buildExport(baseline, dir).entries;
    assert(out.find(e => e.name === 'js/plugins/' + CardDuel.ENTRY.name + '.js'));
    assert(out.find(e => e.name === 'js/plugins.js'));
    const zip = path.join(root, 'out.zip'); fs.writeFileSync(zip, writeZip(out));
    assert(listZip(zip).some(e => e.name.includes('RpgStudio_CardDuel')));

    // 停用：配置不动、脚本不删、登记为关
    r = await call('plugin/card-duel', { enabled: false, duels: [sample] });
    assert.equal(r.status, 200, JSON.stringify(r.result));
    assert.equal(fs.existsSync(path.join(dir, CardDuel.PLUGIN_FILE)), true);
    assert.equal(studio.project.plugins().find(x => x.name === CardDuel.ENTRY.name)?.status, false);
    const off = await call('plugin/card-duel');
    assert.equal(off.result.enabled, false);

    // 校验失败不落盘：名称重复、立绘不存在
    const bad = await call('plugin/card-duel', { enabled: true, duels: [sample, { ...sample, id: 2 }] });
    assert.equal(bad.status, 400); assert.match(bad.result.error, /重复/);
    const badImg = await call('plugin/card-duel', { enabled: true, duels: [{ ...sample, phases: [{ ...sample.phases[0], portrait: '没有这张图' }] }] });
    assert.equal(badImg.status, 400); assert.match(badImg.result.error, /img\/pictures/);
    const afterBad = await call('plugin/card-duel');
    assert.equal(afterBad.result.enabled, false);

    console.log('牌局规则、配置校验、启用/停用、插件指令解析与增量导出通过');
  } finally {
    server.closeAllConnections?.(); server.close(); fs.rmSync(root, { recursive: true, force: true });
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
