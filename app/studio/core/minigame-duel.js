'use strict';
// 小游戏玩法插件「打牌·弱点」（RpgStudio_Minigame_Duel）的工具侧：
// 方案存 System.json → rpgStudioDuelSchemes = { enabled, schemes: [...] }；
// 保留原有牌桌规则（牌组、立绘阶段、弱点坐标）。启用时先安装宿主 RpgStudio_Minigame，再安装本玩法。
const path = require('node:path');
const { need, UserError } = require('../lib/util.js');
const { ensureRuntimePlugin } = require('./runtime-plugin.js');
const Host = require('./minigame-host.js');
const rules = require('../web/minigame-duel-runtime.js');

const KEY = rules.KEY || 'rpgStudioDuelSchemes';
const GAME_ID = rules.GAME_ID || 'duel';
const GAME_NAMES = rules.GAME_NAMES || ['打牌', '弱点对决'];
const QUERIES = rules.QUERIES || [];
const ENTRY = { name: rules.PLUGIN_NAME || 'RpgStudio_Minigame_Duel', status: true, description: 'rpgStudio 小游戏·打牌', parameters: {} };
const HOST_ENTRY = Host.ENTRY;
const HOST_PLUGIN = Host.ENTRY.name;
const PLUGIN_FILE = 'js/plugins/' + ENTRY.name + '.js';
const SOURCE = path.join(__dirname, '../web/minigame-duel-runtime.js');

function profileOf(system) {
  const raw = system?.[KEY];
  if (Array.isArray(raw)) return { enabled: false, schemes: raw };
  return { enabled: raw?.enabled === true, schemes: Array.isArray(raw?.schemes) ? raw.schemes : [] };
}
const list = system => profileOf(system).schemes;
const used = system => profileOf(system).enabled === true;
function schemeOf(system, ref) {
  const all = list(system);
  if (ref == null || ref === '') return all[0] || null;
  return all.find(s => String(s.name) === String(ref) || String(s.id) === String(ref)) || null;
}

// 把界面提交的「整份方案列表」校验成可写盘的数据。images 来自当前工程 img/pictures。
function sanitizeSchemes(rawSchemes, system, project) {
  need(Array.isArray(rawSchemes), '提交的方案列表不正确');
  need(rawSchemes.length <= 24, '最多保存 24 套打牌方案');
  const images = new Set(project.listImages('pictures'));
  const schemes = rawSchemes.map((raw, i) => {
    try {
      const scheme = rules.makeDuel(raw, { images });
      if (scheme.resultVariable > 0) need(project.has('var', scheme.resultVariable), '打牌方案「' + scheme.name + '」的旧式结果变量不存在');
      for (const o of scheme.outcomes || []) {
        const kind = o.kind === 'var' ? 'var' : 'switch';
        need(project.has(kind, o.target), '打牌方案「' + scheme.name + '」的击破结果条件引用的' + (kind === 'var' ? '变量' : '开关') + ' #' + o.target + ' 不存在');
      }
      return scheme;
    } catch (error) {
      if (error instanceof UserError) throw error;
      throw new UserError('第 ' + (i + 1) + ' 套打牌方案：' + error.message);
    }
  });
  const ids = new Set(), names = new Set();
  for (const scheme of schemes) {
    need(!ids.has(scheme.id), '两套打牌方案的编号相同了，请重新新建其中一套');
    need(!names.has(scheme.name), '打牌方案名称「' + scheme.name + '」重复了');
    ids.add(scheme.id); names.add(scheme.name);
  }
  return schemes;
}
const sanitizeDuels = sanitizeSchemes;

function setEnabled(ctx, enabled) {
  if (ctx.workDataDir && ctx.workDataDir()) return;
  // 先宿主后玩法：MZ 按 js/plugins.js 的顺序加载脚本，宿主必须先注册 RpgStudioMiniGames。
  Host.setEnabled(ctx, !!enabled || !!Host.used?.(ctx.project.sys()));
  ensureRuntimePlugin(ctx, { ENTRY: { ...ENTRY, status: !!enabled }, SOURCE });
}

// 修复玩法时先补齐宿主，再补玩法脚本。
function ensureDependencies(ctx) {
  if (ctx.workDataDir && ctx.workDataDir()) return;
  Host.setEnabled(ctx, true);
}

function newScheme(schemes) {
  const next = rules.brandNewDuel();
  next.id = Math.max(0, ...schemes.map(d => Number(d.id) || 0)) + 1;
  const names = new Set(schemes.map(d => d.name));
  let name = next.name;
  for (let n = 2; names.has(name); n++) name = next.name + ' ' + n;
  next.name = name;
  return next;
}
function summary(scheme) {
  const cards = new Set(Array.isArray(scheme.deck) ? scheme.deck : []);
  return { id: scheme.id, name: scheme.name, opponent: scheme.opponent, phases: Array.isArray(scheme.phases) ? scheme.phases.length : 0,
    cards: cards.size, deck: Array.isArray(scheme.deck) ? scheme.deck.length : 0 };
}
function descriptors() {
  return { game: GAME_ID, names: GAME_NAMES, actions: rules.ACTIONS || [], slots: rules.SLOTS || [], queries: QUERIES, params: rules.PARAMS || [] };
}

module.exports = {
  KEY, GAME_ID, GAME_NAMES, QUERIES, ENTRY, HOST_ENTRY, HOST_PLUGIN, SOURCE, PLUGIN_FILE,
  rules, profileOf, list, used, schemeOf, sanitizeSchemes, sanitizeDuels, setEnabled, ensureDependencies, newScheme, summary, descriptors,
};
