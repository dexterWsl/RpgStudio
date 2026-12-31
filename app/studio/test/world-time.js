'use strict';
const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path'), os = require('node:os');
const assert = require('node:assert/strict');
const World = require('../core/world-time');
const { createStudio } = require('../handler');
const { blankData } = require('../core/blank');
const { blankPage } = require('../lib/util');

function runtime(world) {
  const days = [], switches = {}, variables = {}, requests = [];
  class Game_Map {
    setup() {}
    events() { return []; }
    update() {}
    isEventRunning() { return false; }
    requestRefresh() {}
  }
  const values = store => ({ value: id => store[id], setValue: (id, v) => { store[id] = v; } });
  const window = {
    addEventListener() {}, dispatchEvent(e) { if (e.type === 'rpgstudio:daychange') days.push(e.detail.day); },
    CustomEvent: class { constructor(type, { detail }) { Object.assign(this, { type, detail }); } },
  };
  const ctx = {
    Game_Map, Game_Event: class {}, Scene_Map: class {}, Window_Base: class {}, window,
    PluginManager: { registerCommand() {} }, fetch(url) { requests.push(url); return Promise.resolve({ ok: false }); },
    $dataSystem: { [World.KEY]: world, variables: ['', '曜日', '天数'], switches: ['', '夜间', '上课', '平日', '休日'] },
    $gameSystem: {}, $gameVariables: values(variables), $gameSwitches: values(switches),
    $gamePlayer: { isTransferring: () => false }, $gameMessage: { isBusy: () => false }, $gameMap: new Game_Map(),
  };
  vm.runInNewContext(fs.readFileSync(World.SOURCE, 'utf8'), ctx);
  const api = window.RpgStudioWorldTime;
  ctx.$gameMap.setup(1);
  assert.deepEqual(requests, []);
  assert.equal(api.activeSlotFor(1)?.map, 1);
  api.jumpClock('08:00');
  if (world.rules) {
    assert.equal(api.getClockInfo().detail.label, '营业');
    assert.equal(switches[1], true);
  } else {
    assert.equal(api.getClockInfo().detail.label, '上午');
    assert.deepEqual(switches, {});
  }
  assert.equal(variables[1], undefined);
  api.jumpClock('23:59');
  ctx.$gameSystem._rpgStudioClock.frames = 59;
  ctx.$gameMap.update(true);
  assert.deepEqual(days, [2]);
  ctx.$gameMap.setup(1);
  api.jumpClock('次日');
  assert.equal(api.getClockInfo().minute, world.rules?.wake ?? world.clock.start);
  assert.deepEqual(days, [2, 3]);
  api.jumpClock('23:59');
  api.skipToNextPeriod({ silent: true });
  assert.deepEqual(days, [2, 3, 4]);
  if (world.clock.dayVariable) assert.equal(variables[2], 4);
}

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-world-'));
try {
  const files = blankData({ title: 'test', fonts: {} });
  const system = files['System.json'];
  system.switches = ['', '夜间', '上课', '平日', '休日'];
  system.variables = ['', '曜日', '天数'];
  files['Map001.json'].events.push({ id: 1, name: 'A', x: 1, y: 1, note: '', pages: [blankPage()] });
  const slot = { start: 1320, end: 360, map: 1, event: 1, waypoints: [{ x: 1, y: 2 }],
    door: { x: 2, y: 2 }, speed: 3, roam: true, activity: '巡逻' };
  system[World.KEY] = { ...World.worldOf({}), schedules: { 1: [slot] }, otherSetting: true };
  const world = system[World.KEY];
  world.clock.start = 1380;
  world.clock.secondsPerMinute = 1;
  runtime(world);
  fs.mkdirSync(path.join(folder, 'js'));
  fs.mkdirSync(path.join(folder, 'data'));
  fs.writeFileSync(path.join(folder, 'js/plugins.js'), 'var $plugins = [];', 'utf8');
  for (const [name, value] of Object.entries(files)) fs.writeFileSync(path.join(folder, 'data', name), JSON.stringify(value), 'utf8');
  const backups = path.join(folder, 'backups');
  const studio = createStudio({ gameDir: folder, backupsDir: backups });
  const ctx = { project: studio.project, workDataDir: () => '', backupsDir: () => backups };
  const routes = require('../routes/world-time')(ctx);
  const T = studio.tools();
  const save = rules => routes.post['world-time/clock'](T, { ...world.clock, dayVariable: 2, rules });
  const periods = [{ start: 480, label: '营业', switchId: 1 }, { start: 1200, label: '打烊' }];
  assert.throws(() => save({ periods: [...periods, periods[0]] }), /重复/);
  assert.throws(() => save({ periods, lighting: { dawn: 1080 } }), /日出/);
  assert.throws(() => save({ periods, weekdaySwitch: 1 }), /不同开关/);
  save({ periods, wake: 530, quickSkip: true });
  const time = studio.project.sys()[World.KEY];
  assert.equal(time.otherSetting, true);
  runtime(time);
  const update = rows => routes.post['world-time/schedule'](T, { actor: 1, rows });
  assert.throws(() => update([slot, { start: 330, end: 430, map: 1, event: 1 }]), /重叠/);
  update([{ originalIndex: 0, start: 1260, end: 360, map: 1, event: 1 }]);
  assert.deepEqual(studio.project.sys()[World.KEY].schedules[1][0], { ...slot, start: 1260 });
  assert.match(studio.project.map(1).events[1].note, /RpgStudioSchedule:1/);
  console.log('默认时钟、显式开关、绑定与未绑定日期的跨日事件、跨午夜日程及路点保留通过');
} finally { fs.rmSync(folder, { recursive: true, force: true }); }
