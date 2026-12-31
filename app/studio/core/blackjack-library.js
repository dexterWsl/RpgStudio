'use strict';
// 只保存引用。老工程在读取编辑草稿时迁移，未点击保存前不动 System.json。
const { need } = require('../lib/util.js');
const rules = require('../web/minigame-blackjack-runtime.js');

const types = {
  scry: { name: '观星', count: 3, reorder: true, swap: false },
  silence: { name: '沉默', value: 1, unit: 'round' },
  forceDraw: { name: '强制抽牌', op: 'atLeast', value: 7, count: 1 },
  maxDebuff: { name: '压低上限', amount: 2, rounds: 2 },
};
const presets = () => ({
  effects: Object.entries(types).map(([kind, props]) => ({ id: 'ef_' + kind, kind, ...props })),
  skills: [
    { id: 'top3', name: '洞悉牌序', effectIds: ['ef_scry'] },
    { id: 'counter', name: '看穿破绽', effectIds: ['ef_silence', 'ef_maxDebuff'] },
  ],
});
function validateLibrary(raw) {
  function entries(key, label, build) {
    const ids = new Set(), names = new Set();
    need(Array.isArray(raw?.[key]), label + '库格式不正确');
    return raw[key].map(row => {
      const id = String(row?.id || ''), name = String(row?.name || '').trim();
      need(/^[a-zA-Z0-9_-]{1,48}$/.test(id) && !ids.has(id), label + '编号无效或重复了');
      need(name && name.length <= 30 && !names.has(name), label + '名「' + name + '」为空、重复或超过 30 字');
      ids.add(id); names.add(name);
      return { id, name, ...build(row) };
    });
  }
  const effects = entries('effects', '效果', row => {
    need(Object.hasOwn(types, row.kind), '效果「' + row.name + '」类别不正确');
    const e = rules.normalizeSkillEffect(row);
    for (const [k, v] of Object.entries(e)) {
      need(row[k] == null || row[k] === v, '效果「' + row.name + '」的参数无效或超出范围');
    }
    return e;
  });
  const known = new Set(effects.map(e => e.id));
  const skills = entries('skills', '技能', row => {
    const ids = row.effectIds;
    need(Array.isArray(ids) && ids.length > 0 && ids.length <= 8, '技能「' + row.name + '」需要 1～8 个效果');
    need(ids.every(id => known.has(id)), '技能「' + row.name + '」引用的效果已不存在，请先移除引用');
    return { effectIds: ids.slice() };
  });
  return { skills, effects };
}
function append(rows, prefix, name, props) {
  let n = rows.length + 1;
  while (rows.some(r => r.id === prefix + n)) n++;
  let title = name;
  for (let i = 2; rows.some(r => r.name === title); i++) title = name.slice(0, 24) + '·' + i;
  const id = prefix + n;
  rows.push({ id, name: title, ...props });
  return id;
}
function draft(schemes, raw) {
  const library = validateLibrary(raw ?? presets());
  const effectId = e => {
    const normalized = rules.normalizeSkillEffect(e);
    const found = library.effects.find(f => Object.keys(normalized).every(k => f[k] === normalized[k]));
    return found?.id || append(library.effects, 'e', types[normalized.kind].name, normalized);
  };
  function skillId(name, effects) {
    const effectIds = effects.map(effectId);
    const known = library.skills.find(s => s.name === name && JSON.stringify(s.effectIds) === JSON.stringify(effectIds));
    return known?.id || append(library.skills, 'k', name, { effectIds });
  }
  let migrated = false;
  const rows = schemes.map(s => {
    if (Array.isArray(s?.loadout)) return s;
    const old = rules.normalizeScheme(s);
    const loadout = old.skillCards.map(({ effects, name, ...c }) => ({ ...c, skillId: skillId(name, effects) }));
    const { breakEffects, ...weak } = old.weak;
    weak.breakSkillIds = [];
    // 旧击破效果最多十条，按原顺序分成最多八条一组。
    for (let i = 0; i < breakEffects.length; i += 8) {
      weak.breakSkillIds.push(skillId(old.name.slice(0, 22) + '·击破', breakEffects.slice(i, i + 8)));
    }
    migrated ||= !!(loadout.length || breakEffects.length);
    const { skillCards, ...rest } = s || {};
    return { ...rest, loadout, weak };
  });
  return { library, schemes: rows, migrated };
}

// 旧表单的击破技能只转换一次。优先于原有的击破台词，保持旧执行顺序。
function eventDraft(schemes, raw) {
  const result = draft(schemes, raw);
  result.schemes = result.schemes.map(s => {
    if (s.weak?.breakResult !== 'effects') return s;
    const ids = s.weak.breakSkillIds || [];
    const lines = ids.map(id => {
      const skill = result.library.skills.find(row => row.id === id);
      need(skill, '方案「' + s.name + '」有不存在的击破技能');
      return '#发动技能 ' + skill.name;
    });
    const prev = s.scripts?.broken;
    if (prev) lines.push(typeof prev === 'string' ? prev : prev.text);
    const scripts = { ...s.scripts };
    if (lines.length) scripts.broken = { text: lines.join('\n') };
    result.migrated = true;
    return { ...s, scripts, weak: { ...s.weak, breakSkillIds: [], breakResult: 'normal' } };
  });
  return result;
}
function template() {
  const s = rules.brandNewScheme();
  const buttons = [['hit', '要牌'], ['stand', '停牌'], ['double', '加倍'], ['forfeit', '认输']];
  s.screens[0].buttons = buttons.map(([action, label], i) => ({
    id: 'b_' + action, label, style: 'button', x: [30, 44, 58, 86][i], y: 91, w: 12, h: 7, bind: { type: 'rule', action },
  }));
  s.loadout = []; s.weak.breakSkillIds = [];
  delete s.skillCards; delete s.weak.breakEffects;
  return s;
}
module.exports = { draft, eventDraft, validateLibrary, template, types, presets };
