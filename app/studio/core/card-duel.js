'use strict';
// 牌局·弱点：打牌干扰 → 在立绘上标出弱点 → 按 X / 点 X 击破 → 换下一幕立绘。
// 配置保存在 System.json 的 rpgStudioCardDuels = { enabled, duels: [...] }。
// 规则、默认值和运行时共用 web/card-duel-runtime.js，避免编辑器与试玩两套逻辑。
const fs = require('node:fs');
const path = require('node:path');
const { need, UserError } = require('../lib/util.js');
const { ensureRuntimePlugin } = require('./runtime-plugin.js');
const rules = require('../web/card-duel-runtime.js');

const KEY = rules.KEY || 'rpgStudioCardDuels';
const ENTRY = { name: 'RpgStudio_CardDuel', status: true, description: 'rpgStudio 牌局·弱点', parameters: {} };
const PLUGIN_FILE = 'js/plugins/' + ENTRY.name + '.js';
const SOURCE = path.join(__dirname, '../web/card-duel-runtime.js');

function profileOf(system) {
  const raw = system?.[KEY];
  if (Array.isArray(raw)) return { enabled: false, duels: raw };
  return { enabled: raw?.enabled === true, duels: Array.isArray(raw?.duels) ? raw.duels : [] };
}
const list = system => profileOf(system).duels;
const used = system => profileOf(system).enabled === true;

function duelOf(system, ref) {
  const duels = list(system);
  if (ref == null || ref === '') return duels[0] || null;
  return duels.find(d => String(d.name) === String(ref) || String(d.id) === String(ref)) || null;
}

// 把界面提交的「整份牌局列表」校验成可写盘的数据。images 来自当前工程的 img/pictures。
function sanitizeDuels(rawDuels, system, project) {
  need(Array.isArray(rawDuels), '提交的牌局列表不正确');
  need(rawDuels.length <= 24, '最多保存 24 场牌局');
  const images = new Set(project.listImages('pictures'));
  const duels = rawDuels.map((raw, i) => {
    try {
      const duel = rules.makeDuel(raw, { images });
      if (duel.resultVariable > 0) need(project.has('var', duel.resultVariable), '牌局「' + duel.name + '」的结果变量不存在');
      return duel;
    } catch (error) {
      if (error instanceof UserError) throw error;
      throw new UserError('第 ' + (i + 1) + ' 场牌局：' + error.message);
    }
  });
  const ids = new Set(), names = new Set();
  for (const duel of duels) {
    need(!ids.has(duel.id), '两场牌局的编号相同了，请重新新建其中一场');
    need(!names.has(duel.name), '牌局名称「' + duel.name + '」重复了');
    ids.add(duel.id); names.add(duel.name);
  }
  return duels;
}

// 用编辑器保存的结果更新插件状态：启用就安装/更新脚本并登记；停用只改登记，不删脚本。
function setEnabled(ctx, enabled) {
  if (ctx.workDataDir && ctx.workDataDir()) return;
  // installRuntimePlugin 在「未安装且要求停用」时不写入任何东西；已安装则只把登记改成 false。
  ensureRuntimePlugin(ctx, { ENTRY: { ...ENTRY, status: !!enabled }, SOURCE });
}

function newDuel(duels) {
  const next = rules.brandNewDuel();
  next.id = Math.max(0, ...duels.map(d => Number(d.id) || 0)) + 1;
  const names = new Set(duels.map(d => d.name));
  let name = next.name;
  for (let n = 2; names.has(name); n++) name = next.name + ' ' + n;
  next.name = name;
  return next;
}

function summary(duel) {
  const cards = new Set(Array.isArray(duel.deck) ? duel.deck : []);
  return { id: duel.id, name: duel.name, opponent: duel.opponent, phases: Array.isArray(duel.phases) ? duel.phases.length : 0,
    cards: cards.size, deck: Array.isArray(duel.deck) ? duel.deck.length : 0 };
}

module.exports = { KEY, ENTRY, SOURCE, PLUGIN_FILE, rules, profileOf, list, used, duelOf, sanitizeDuels, setEnabled, newDuel, summary };
