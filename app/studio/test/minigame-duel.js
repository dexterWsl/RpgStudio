'use strict';
// node app/studio/test/minigame-duel.js
// 小游戏·打牌：规则继承、查询语义、#小游戏 打牌 语法、方案校验、宿主+打牌拆分安装/修复/停用。
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http');
const Duel = require('../core/minigame-duel.js');
const Host = require('../core/minigame-host.js');
const Blackjack = require('../core/minigame-blackjack.js');
const rules = Duel.rules;
const { blankData } = require('../core/blank');
const { createStudio } = require('../handler');

function duel(over = {}) {
  return {
    id: 1, name: '测试方案', title: '测试牌桌', opponent: '对手', opening: '', winText: '', loseText: '', resultVariable: 0,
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
    ...over,
  };
}
const img = new Set(['portrait', 'portrait2']);

async function run() {
  // ---------- 纯规则与查询语义 ----------
  const d = rules.makeDuel(duel(), { images: img });
  const s = rules.createDuelState(d, () => 0.5);
  assert.equal(s.focus, 12); assert.equal(s.status, 'playing');
  let q = rules.computeQueries(s, d);
  assert.equal(q.victory, false); assert.equal(q.defeat, false); assert.equal(q.weakBroken, false); assert.equal(q.brokenCount, 0); assert.equal(q.allBroken, false);
  assert.equal(rules.paramsOf(d).phases, 2);

  // 第一幕：真实打出一张干扰牌、暴露并击破弱点
  s.hand = ['probe', 'probe', 'guard']; s.deck = ['probe', 'guard', 'think']; s.energy = 3;
  const r1 = rules.playCard(s, d, 0); assert.equal(r1.ok, true); assert.equal(r1.revealedNow, true); assert.equal(s.revealed, true);
  assert.equal(rules.breakWeakness(s, d).ok, true); assert.equal(s.phase, 1);
  q = rules.computeQueries(s, d);
  assert.equal(q.weakBroken, true); assert.equal(q.brokenCount, 1); assert.equal(q.allBroken, false); assert.equal(q.victory, false);

  // 最后一幕：全部击破 -> 胜利；击破数为总幕数
  s.phase = d.phases.length - 1; s.revealed = true; s.pressure = d.phases[s.phase].threshold;
  assert.equal(rules.breakWeakness(s, d).won, true); assert.equal(s.status, 'won');
  q = rules.computeQueries(s, d);
  assert.equal(q.victory, true); assert.equal(q.complete, true); assert.equal(q.weakBroken, true); assert.equal(q.brokenCount, 2); assert.equal(q.allBroken, true);
  assert.equal(q.focus, 12); assert.equal(q.turns, 1); assert.equal(rules.resultOf(s), 1);

  // 集中力归零：失败，不算中途退出
  const lost = rules.createDuelState(d, () => 0.5); lost.focus = 2; lost.hand = []; lost.shield = 0;
  rules.endTurn(lost, d, () => 0.5); assert.equal(lost.status, 'lost'); assert.equal(lost.focus, 0);
  q = rules.computeQueries(lost, d);
  assert.equal(q.defeat, true); assert.equal(q.complete, true); assert.equal(q.aborted, false); assert.equal(q.victory, false); assert.equal(rules.resultOf(lost), -1);

  // 认输：中途退出；旧式结果变量为 -1，但 defeat=false / complete=false
  const quit = rules.createDuelState(d, () => 0.5); quit.status = 'aborted'; quit.gaveUp = true;
  q = rules.computeQueries(quit, d);
  assert.equal(q.aborted, true); assert.equal(q.defeat, false); assert.equal(q.complete, false); assert.equal(rules.resultOf(quit), -1);

  // 击破后的三种结果：正常规则 / 必赢整局 / 必输整局；可立即结束或继续游戏
  const withBreak = (first, after) => rules.makeDuel(duel({ phases: duel().phases.map((p, i) => i === 0 ? { ...p, breakResult: first, breakAfter: after } : p) }), { images: img });
  const breakOne = (duelScheme) => { const state = rules.createDuelState(duelScheme, () => 0.5); state.phase = 0; state.revealed = true; return { state, res: rules.breakWeakness(state, duelScheme) }; };
  {
    const dEndWin = withBreak('win', 'end'); const w = breakOne(dEndWin);
    assert.equal(w.res.ended, true); assert.equal(w.res.won, true); assert.equal(w.state.status, 'won'); assert.equal(w.state.endReason, 'scripted'); assert.equal(w.state.phase, 1);
    assert.equal(rules.computeQueries(w.state, dEndWin).victory, true); assert.equal(rules.computeQueries(w.state, dEndWin).allBroken, false);
    const dEndLose = withBreak('lose', 'end'); const l = breakOne(dEndLose);
    assert.equal(l.res.ended, true); assert.equal(l.res.won, false); assert.equal(l.state.status, 'lost'); assert.equal(l.state.endReason, 'scripted'); assert.equal(rules.computeQueries(l.state, dEndLose).defeat, true);
    assert.equal(rules.computeQueries(l.state, dEndLose).weakBroken, true);

    // 必赢 + 继续：第一幕击破不结束；之后照常打，最后按锁定结果判胜（即使集中力耗尽）
    const dContWin = withBreak('win', 'continue'); const sWin = rules.createDuelState(dContWin, () => 0.5);
    sWin.phase = 0; sWin.revealed = true; let br = rules.breakWeakness(sWin, dContWin);
    assert.equal(br.ended, false); assert.equal(sWin.status, 'playing'); assert.equal(sWin.finalOverride, 'win'); assert.equal(sWin.phase, 1);
    sWin.phase = dContWin.phases.length - 1; sWin.revealed = true; br = rules.breakWeakness(sWin, dContWin);
    assert.equal(br.ended, true); assert.equal(sWin.status, 'won'); assert.equal(sWin.endReason, 'scripted');
    assert.equal(rules.computeQueries(sWin, dContWin).victory, true); assert.equal(rules.computeQueries(sWin, dContWin).allBroken, true);

    // 必输 + 继续：后面就算击破全部弱点，最终也按锁定为失败；集中力归零则直接按锁定结果（胜/负）结束
    const dContLose = withBreak('lose', 'continue'); const sLose = rules.createDuelState(dContLose, () => 0.5);
    sLose.phase = 0; sLose.revealed = true; br = rules.breakWeakness(sLose, dContLose);
    assert.equal(br.ended, false); assert.equal(sLose.finalOverride, 'lose'); assert.equal(sLose.status, 'playing');
    sLose.phase = dContLose.phases.length - 1; sLose.revealed = true; br = rules.breakWeakness(sLose, dContLose);
    assert.equal(br.ended, true); assert.equal(sLose.status, 'lost'); assert.equal(sLose.endReason, 'scripted'); assert.equal(rules.computeQueries(sLose, dContLose).defeat, true); assert.equal(rules.computeQueries(sLose, dContLose).allBroken, true);
    const sFocusWin = rules.createDuelState(d, () => 0.5); sFocusWin.finalOverride = 'win'; sFocusWin.focus = 1; sFocusWin.shield = 0; sFocusWin.hand = [];
    rules.endTurn(sFocusWin, d, () => 0.5); assert.equal(sFocusWin.status, 'won'); assert.equal(sFocusWin.endReason, 'scripted');
    const sFocusLose = rules.createDuelState(d, () => 0.5); sFocusLose.finalOverride = 'lose'; sFocusLose.focus = 1; sFocusLose.shield = 0; sFocusLose.hand = [];
    rules.endTurn(sFocusLose, d, () => 0.5); assert.equal(sFocusLose.status, 'lost'); assert.equal(sFocusLose.endReason, 'scripted');

    // 旧方案默认 normal；新方案两幕都带明确默认
    assert.equal(d.phases[0].breakResult, 'normal'); assert.equal(d.phases[0].breakAfter, 'end');
    assert.equal(rules.brandNewDuel().phases[0].breakResult, 'normal'); assert.equal(rules.brandNewDuel().phases[0].breakAfter, 'end');
    assert.equal(rules.normalizeDuel(duel({ phases: [{ ...duel().phases[0], breakResult: 'bogus', breakAfter: 'bogus' }] })).phases[0].breakResult, 'normal');
  }
  // 击破时的结果条件（剧情杀）：开关/变量、幕次、命中覆盖本幕设置
  {
    const oldSw = globalThis.$gameSwitches, oldVar = globalThis.$gameVariables;
    const flags = {};
    globalThis.$gameSwitches = { value: id => !!flags['s' + id] };
    globalThis.$gameVariables = { value: id => flags['v' + id] || 0 };
    try {
      const condWin = (outcomes) => rules.makeDuel(duel({ outcomes }), { images: img });
      const dSwitch = condWin([{ kind: 'switch', target: 1, value: true, rounds: '*', result: 'win', after: 'end' }]);
      flags.s1 = true;
      const hit = breakOne(dSwitch);
      assert.equal(hit.res.conditional, true); assert.equal(hit.res.forced, true); assert.equal(hit.res.result, 'win'); assert.equal(hit.res.ended, true); assert.equal(hit.state.status, 'won'); assert.equal(hit.state.endReason, 'scripted');
      flags.s1 = false;
      const miss = breakOne(dSwitch);
      assert.equal(miss.res.conditional, false); assert.equal(miss.res.forced, false); assert.equal(miss.res.ended, false); assert.equal(miss.state.status, 'playing'); assert.equal(miss.state.phase, 1);
      // 变量条件 + 生效幕 2：第 1 幕不触发，第 2 幕必输并继续（锁定整局失败）
      const dVar = condWin([{ kind: 'var', target: 2, op: '>=', amount: 3, rounds: '2', result: 'lose', after: 'continue' }]);
      flags.v2 = 3;
      const noHit = breakOne(dVar); assert.equal(noHit.res.conditional, false); assert.equal(noHit.res.ended, false); assert.equal(noHit.state.finalOverride, '');
      const s2 = rules.createDuelState(dVar, () => 0.5); s2.phase = 1; s2.revealed = true;
      const second = rules.breakWeakness(s2, dVar);
      assert.equal(second.conditional, true); assert.equal(second.ended, true); assert.equal(second.result, 'lose'); assert.equal(s2.status, 'lost'); assert.equal(s2.endReason, 'scripted'); assert.equal(s2.finalOverride, 'lose');
      // 不命中/已设条件时，本幕自己的 breakResult 依然生效
      const dBoth = rules.makeDuel(duel({ phases: duel().phases.map((p, i) => i === 0 ? { ...p, breakResult: 'win', breakAfter: 'end' } : p), outcomes: [{ kind: 'switch', target: 1, value: true, rounds: '*', result: 'lose', after: 'end' }] }), { images: img });
      flags.s1 = false; const own = breakOne(dBoth); assert.equal(own.state.status, 'won');
      flags.s1 = true; const overridden = breakOne(dBoth); assert.equal(overridden.state.status, 'lost'); assert.equal(overridden.res.conditional, true);
      // 旧方案默认空；非法条件校验
      assert.deepEqual(d.outcomes, []);
      assert.equal(rules.brandNewDuel().outcomes.length, 0);
      assert.throws(() => rules.makeDuel(duel({ outcomes: [{ kind: 'switch', target: 1, value: true, rounds: 'x', result: 'win', after: 'end' }] }), { images: img }), /生效幕/);
    } finally {
      if (oldSw === undefined) delete globalThis.$gameSwitches; else globalThis.$gameSwitches = oldSw;
      if (oldVar === undefined) delete globalThis.$gameVariables; else globalThis.$gameVariables = oldVar;
    }
  }

  // 校验：相位立绘必须存在；弱点坐标、牌组引用、牌效果
  assert.equal(rules.makeDuel(duel(), { images: img }).name, '测试方案');
  assert.throws(() => rules.makeDuel(duel({ phases: [{ ...duel().phases[0], portrait: 'nope' }] }), { images: img }), /不在 img\/pictures/);
  assert.throws(() => rules.makeDuel(duel({ phases: [{ ...duel().phases[0], weakPoints: [] }] }), { images: img }), /至少要有 1 个弱点/);
  assert.throws(() => rules.makeDuel(duel({ phases: [{ ...duel().phases[0], weakPoints: [{ label: 'x', x: 101, y: 0 }] }] }), { images: img }), /0～100/);
  assert.throws(() => rules.makeDuel(duel({ deck: ['probe', 'probe', 'guard', 'guard', 'think', 'missing'] }), { images: img }), /不存在/);

  // ---------- 临时工程：新语法、保存/启用、宿主+打法插件安装与修复 ----------
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-minidual-'));
  const dir = path.join(root, 'game'), backups = path.join(root, 'backups');
  fs.mkdirSync(path.join(dir, 'data'), { recursive: true }); fs.mkdirSync(path.join(dir, 'js'), { recursive: true }); fs.mkdirSync(path.join(dir, 'img/pictures'), { recursive: true });
  const data = blankData({ title: '打牌测试', fonts: {} });
  data['System.json'].switches[1] = '看穿女王'; data['System.json'].switches[2] = '赢下牌局'; data['System.json'].variables[1] = '牌局结果';
  data['System.json'].advanced.screenWidth = 1104; data['System.json'].advanced.screenHeight = 621;
  for (const [name, value] of Object.entries(data)) fs.writeFileSync(path.join(dir, 'data', name), JSON.stringify(value), 'utf8');
  fs.writeFileSync(path.join(dir, 'js/plugins.js'), 'var $plugins = [];\n', 'utf8');
  fs.writeFileSync(path.join(dir, 'img/pictures/portrait.png'), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  fs.writeFileSync(path.join(dir, 'img/pictures/portrait2.png'), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const studio = createStudio({ gameDir: dir, backupsDir: backups });
  const server = http.createServer((req, res) => studio.handle(req, res));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const base = 'http://127.0.0.1:' + server.address().port + '/api/studio/';
    const p = await (await fetch(base + 'project')).json();
    const call = async (route, body) => {
      const response = await fetch(base + route, body === undefined ? { headers: { 'x-studio-project': p.projectKey } } : { method: 'POST', headers: { 'content-type': 'application/json', 'x-studio-project': p.projectKey }, body: JSON.stringify(body) });
      const result = await response.json();
      return { status: response.status, result };
    };
    const before = await call('plugin/minigame-duel'); assert.equal(before.status, 200); assert.equal(before.result.enabled, false); assert.deepEqual(before.result.schemes, []);
    assert(before.result.descriptors.names.includes('打牌')); assert(before.result.descriptors.queries.some(x => x.names.includes('弱点击破'))); assert(before.result.template.name === '新打牌方案');

    const sample = duel();
    let r = await call('plugin/minigame-duel', { enabled: true, schemes: [sample] });
    assert.equal(r.status, 200, JSON.stringify(r.result)); assert.equal(r.result.enabled, true); assert.equal(r.result.schemes[0].name, '测试方案');
    // 宿主先于打牌加载
    assert.equal(fs.existsSync(path.join(dir, Host.PLUGIN_FILE)), true); assert.equal(fs.existsSync(path.join(dir, Duel.PLUGIN_FILE)), true);
    const listNames = studio.project.plugins().map(x => x.name); assert(listNames.indexOf(Host.ENTRY.name) >= 0 && listNames.indexOf(Host.ENTRY.name) < listNames.indexOf(Duel.ENTRY.name));
    const after = await call('plugin/minigame-duel'); assert.equal(after.result.enabled, true); assert.equal(after.result.active, true); assert.equal(after.result.hostActive, true); assert.equal(after.result.issue, ''); assert.equal(after.result.plugin, Duel.ENTRY.name);
    const market = await call('plugins'); assert.equal(market.result.market.find(x => x.id === Duel.ENTRY.name).enabled, true); assert.equal(market.result.market.find(x => x.id === Host.ENTRY.name).enabled, true); assert.equal(market.result.market.find(x => x.id === Duel.ENTRY.name).issue, '');
    assert.equal(market.result.market.filter(x => x.id === Duel.ENTRY.name).length, 1);

    // 语法：开始与查询编译；与 21点 的查询互不串用
    let line = await call('line/parse?text=' + encodeURIComponent('#小游戏 打牌 测试方案'));
    assert.equal(line.status, 200, JSON.stringify(line.result));
    const startCmd = line.result.items[0].commands[0]; assert.equal(startCmd.code, 357); assert.equal(startCmd.parameters[0], Host.ENTRY.name); assert.deepEqual(startCmd.parameters[3], { game: 'duel', scheme: '测试方案' });
    line = await call('line/parse?text=' + encodeURIComponent('#如果 小游戏 打牌 弱点击破\n  #开关 看穿女王 开\n#结束'));
    assert.equal(line.status, 200); assert.equal(line.result.items[0].cond, '小游戏 打牌 弱点击破');
    const T = studio.tools();
    let cmds = T.script.scriptCommands(T.script.parseScript('#如果 小游戏 打牌 击破数 >= 2\n#结束', { trackLines: true }));
    assert.equal(cmds[0].code, 111); assert.equal(cmds[0].parameters[0], 12); assert.equal(cmds[0].parameters[1], 'RpgStudioMiniGames.query("duel","brokenCount") >= 2');
    assert.throws(() => T.script.parseScript('#如果 小游戏 打牌 平局\n#结束', { trackLines: true }), /没有叫「平局」的查询/);
    assert.equal(T.script.scriptCommands(T.script.parseScript('#如果 小游戏 21点 弱点击破\n#结束', { trackLines: true }))[0].parameters[1], 'RpgStudioMiniGames.query("blackjack","weakBroken")');
    assert.throws(() => T.script.parseScript('#如果 小游戏 21点 回合数 >= 2\n#结束', { trackLines: true }), /没有叫「回合数」的查询/);
    assert.throws(() => T.script.parseScript('#如果 小游戏 打牌 剩余集中力\n#结束', { trackLines: true }), /数值查询/);
    assert.throws(() => T.script.parseScript('#小游戏 打牌 不存在的方案', {}), /找不到小游戏方案/);

    // 事件保存/阅读：357 发给宿主，查询走 query("duel", ...)，编辑框还原 #小游戏 打牌
    const ev = await call('event/create', { map: 1, x: 10, y: 10, name: '打牌语法测试' }); assert.equal(ev.status, 200, JSON.stringify(ev.result)); const evId = ev.result.id;
    const text = '塞蕾丝缇雅：来一局。\n#小游戏 打牌 测试方案\n#如果 小游戏 打牌 弱点击破\n  #开关 看穿女王 开\n#结束\n#如果 小游戏 打牌 胜利\n  #开关 赢下牌局 开\n#结束';
    const ts = await call('text', { at: { type: 'map', map: 1, ev: evId, page: 0 }, text }); assert.equal(ts.status, 200, JSON.stringify(ts.result));
    const evList = JSON.parse(fs.readFileSync(path.join(dir, 'data/Map001.json'), 'utf8')).events[evId].pages[0].list;
    const hostStart = evList.find(c => c.code === 357); assert.equal(hostStart.parameters[0], Host.ENTRY.name); assert.deepEqual(hostStart.parameters[3], { game: 'duel', scheme: '测试方案' });
    assert.equal(evList.filter(c => c.code === 111).length, 2); assert(evList.some(c => c.code === 111 && c.parameters[1] === 'RpgStudioMiniGames.query("duel","weakBroken")'));
    const al = T.merger.analyzeList(evList, { baseIndent: 0 }); assert.match(al.text, /#小游戏 打牌 测试方案/); assert.match(al.text, /■ 如果 小游戏 打牌 弱点击破/);

    // 校验失败不落盘
    let bad = await call('plugin/minigame-duel', { enabled: true, schemes: [sample, { ...sample, id: 2 }] }); assert.equal(bad.status, 400); assert.match(bad.result.error, /重复/);
    bad = await call('plugin/minigame-duel', { enabled: true, schemes: [{ ...sample, phases: [{ ...sample.phases[0], portrait: 'nope' }] }] }); assert.equal(bad.status, 400); assert.match(bad.result.error, /不在 img\/pictures/);
    const still = await call('plugin/minigame-duel'); assert.equal(still.result.enabled, true); assert.equal(still.result.schemes[0].name, '测试方案');

    // 修复玩法：两个脚本都丢失时，修复玩法会自动先补宿主
    fs.rmSync(path.join(dir, Host.PLUGIN_FILE)); fs.rmSync(path.join(dir, Duel.PLUGIN_FILE));
    const broken = await call('plugins'); assert.equal(broken.result.market.find(x => x.id === Duel.ENTRY.name).issue, '缺少脚本'); assert.equal(broken.result.market.find(x => x.id === Host.ENTRY.name).issue, '缺少脚本');
    const repaired = await call('plugin/repair', { id: Duel.ENTRY.name }); assert.equal(repaired.status, 200, JSON.stringify(repaired.result));
    assert.equal(fs.readFileSync(path.join(dir, Host.PLUGIN_FILE), 'utf8'), fs.readFileSync(Host.SOURCE, 'utf8')); assert.equal(fs.readFileSync(path.join(dir, Duel.PLUGIN_FILE), 'utf8'), fs.readFileSync(Duel.SOURCE, 'utf8'));
    assert.equal((await call('plugins')).result.market.find(x => x.id === Duel.ENTRY.name).issue, '');

    // 停用：配置不动、脚本不删、宿主和玩法登记都为关
    r = await call('plugin/minigame-duel', { enabled: false, schemes: [sample] }); assert.equal(r.status, 200, JSON.stringify(r.result));
    assert.equal(fs.existsSync(path.join(dir, Duel.PLUGIN_FILE)), true); assert.equal(fs.existsSync(path.join(dir, Host.PLUGIN_FILE)), true);
    assert.equal(studio.project.plugins().find(x => x.name === Duel.ENTRY.name)?.status, false); assert.equal(studio.project.plugins().find(x => x.name === Host.ENTRY.name)?.status, false);

    // 玩法源码不内置具体角色/方案；宿主仍不认识 21点/打牌
    const hostSrc = fs.readFileSync(Host.SOURCE, 'utf8'), duelSrc = fs.readFileSync(Duel.SOURCE, 'utf8'), bjSrc = fs.readFileSync(Blackjack.SOURCE, 'utf8');
    assert.doesNotMatch(hostSrc, /blackjack|21点|打牌|塞蕾丝缇雅|celes/i);
    assert.doesNotMatch(duelSrc, /塞蕾丝缇雅|celes/i); assert.match(duelSrc, /host\.registerGame\(/); assert.match(duelSrc, /class Scene_Duel/);
    assert.doesNotMatch(bjSrc, /塞蕾丝缇雅|celes|打牌/);

    console.log('小游戏·打牌：规则与查询语义、#小游戏 打牌 语法、方案校验、宿主+打牌安装/修复/停用通过');
  } finally { server.closeAllConnections?.(); server.close(); fs.rmSync(root, { recursive: true, force: true }); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
