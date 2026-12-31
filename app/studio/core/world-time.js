'use strict';
const path = require('node:path');

const { need, int } = require('../lib/util.js');
const { rulesOf } = require('../web/world-time-runtime.js');

const KEY = 'rpgStudioWorldTime';
const name = 'RpgStudio_WorldTime';
const ENTRY = { name, status: true, description: 'rpgStudio 世界时间与人物日程', parameters: {} };
const PLUGIN_FILE = 'js/plugins/' + name + '.js';
const SOURCE = path.join(__dirname, '../web/world-time-runtime.js');
const defaults = { start: 480, secondsPerMinute: 2, dayVariable: 0, minuteVariable: 0, weekdayVariable: 0, weekOrigin: 1 };
// 保留工程自己声明的通用展示配置（如 hudDetail / hudLabel），编辑器改时钟或日程时不会把它们抹掉。
const worldOf = system => ({ ...(system?.[KEY] || {}), clock: { ...defaults, ...system?.[KEY]?.clock }, schedules: system?.[KEY]?.schedules || {} });
const used = system => !!system?.[KEY];
const scheduleTag = id => `<RpgStudioSchedule:${id}>`;
function clockVariables(system) {
  const clock = worldOf(system).clock;
  return [clock.dayVariable, clock.minuteVariable, clock.weekdayVariable].filter(Boolean);
}

// 在编辑器边界校验，旧工程的额外显示字段和自定义时段标识继续保留。
function parseRules(world, input, project, groups) {
  const old = rulesOf(world);
  const minute = value => {
    const m = int(value, '时间需要精确到分钟');
    need(m >= 0 && m < 1440, '时间要在 00:00 到 23:59 之间');
    return m;
  };
  const binding = value => {
    const id = int(value ?? 0);
    need(!id || (id > 0 && project.has('switch', id) && !Object.hasOwn(groups, id)), '请选择可写入的普通开关');
    return id;
  };
  const rows = input.periods ?? old.periods;
  need(Array.isArray(rows) && rows.length > 0 && rows.length <= 32, '请设置 1～32 个时段');
  const periods = rows.map(row => {
    const start = minute(row.start), label = String(row.label || '').trim();
    need(label && label.length <= 40, '时段名称请填写 1～40 个字');
    const prev = old.periods.find(p => p.start === (row.originalStart ?? start));
    return { start, label, switchId: binding(row.switchId),
      ...(prev?.color ? { color: prev.color } : {}),
      ...(prev && prev.period !== prev.label ? { period: prev.period } : {}) };
  }).sort((a, b) => a.start - b.start);
  need(new Set(periods.map(p => p.start)).size === periods.length, '时段开始时间不能重复');
  const weekdaySwitch = binding(input.weekdaySwitch ?? old.weekdaySwitch);
  const weekendSwitch = binding(input.weekendSwitch ?? old.weekendSwitch);
  const days = [weekdaySwitch, weekendSwitch].filter(Boolean);
  need(new Set(days).size === days.length && !periods.some(p => days.includes(p.switchId)), '工作日、周末和时段请使用不同开关');
  const lighting = { ...old.lighting };
  const values = input.lighting || {};
  for (const k of ['dawn', 'dusk', 'night', 'from', 'to']) lighting[k] = minute(values[k] ?? lighting[k]);
  need(lighting.dawn > 0 && lighting.dawn < lighting.dusk && lighting.dusk < lighting.night, '请按日出、黄昏、入夜的顺序设置时间，日出需晚于 00:00');
  for (const k of ['nightOnly', 'npcLights', 'blackout']) lighting[k] = (values[k] ?? lighting[k]) === true;
  need(!lighting.blackout || lighting.from !== lighting.to, '停电和恢复供电时间不能相同');
  for (const k of ['npcText', 'notice']) lighting[k] = String(values[k] ?? lighting[k]).trim().slice(0, 200);
  return { ...old, wake: minute(input.wake ?? old.wake), quickSkip: (input.quickSkip ?? old.quickSkip) === true,
    weekdaySwitch, weekendSwitch, periods, lighting };
}

module.exports = { rulesOf, parseRules, KEY, ENTRY, PLUGIN_FILE, SOURCE, used, worldOf, scheduleTag, clockVariables };
