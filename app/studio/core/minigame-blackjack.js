'use strict';
// 小游戏玩法插件「21点」（RpgStudio_Minigame_Blackjack）的工具侧：方案（多画面 + 按钮 + 绑定事件 + 规则参数）保存在 System.json 的 rpgStudioBlackjack。
// 本文件负责校验/启用/事件编译；规则与场景在 web/minigame-blackjack-runtime.js。
// 启用时自动先安装通用宿主 RpgStudio_Minigame，再安装本玩法；宿主负责 #小游戏 指令、等待、结果与查询接口。
const Library = require('./blackjack-library.js');
const { screenOf } = require('./portrait-region.js');
const { hooks, compileEvents } = require('./blackjack-scripts.js');
const path = require('node:path');
const { need, UserError } = require('../lib/util.js');
const { ensureRuntimePlugin } = require('./runtime-plugin.js');
const Host = require('./minigame-host.js');
const rules = require('../web/minigame-blackjack-runtime.js');

const KEY = rules.KEY || 'rpgStudioBlackjack';
const ENTRY = { name: rules.PLUGIN_NAME || 'RpgStudio_Minigame_Blackjack', status: true, description: 'rpgStudio 小游戏·21点', parameters: {} };
const PLUGIN_FILE = 'js/plugins/' + ENTRY.name + '.js';
const SOURCE = path.join(__dirname, '../web/minigame-blackjack-runtime.js');
const HOST_ENTRY = Host.ENTRY;
const HOST_PLUGIN = Host.ENTRY.name;
const GAME_ID = rules.GAME_ID, GAME_NAMES = rules.GAME_NAMES, PARAMS = rules.PARAMS, ACTIONS = rules.ACTIONS, SLOTS = rules.SLOTS, QUERIES = rules.QUERIES;

function profileOf(system) {
  const raw = system?.[KEY];
  if (Array.isArray(raw)) return { enabled: false, schemes: raw };
  return { library: raw?.library, enabled: raw?.enabled === true, schemes: Array.isArray(raw?.schemes) ? raw.schemes : [] };
}
const list = system => profileOf(system).schemes;
const used = system => profileOf(system).enabled === true;
function schemeOf(system, ref) {
  const all = list(system);
  if (ref == null || ref === '') return all[0] || null;
  return all.find(s => String(s.name) === String(ref) || String(s.id) === String(ref)) || null;
}

function sanitizeSchemes(rawSchemes, system, project, library = system?.[KEY]?.library) {
  need(Array.isArray(rawSchemes), '提交的方案列表不正确');
  need(rawSchemes.length <= rules.MAX_SCHEMES, '最多保存 ' + rules.MAX_SCHEMES + ' 套方案');
  const images = new Set(project.listImages('pictures'));
  const schemes = rawSchemes.map((raw, i) => {
    try {
      const scheme = rules.makeScheme(raw, { images, library, screen: screenOf(system) });
      if (Array.isArray(raw.loadout)) {
        scheme.loadout = scheme.skillCards.map(({ name, effects, ...c }, index) => ({ ...c, skillId: raw.loadout[index].skillId }));
        scheme.weak.breakSkillIds = (raw.weak?.breakSkillIds || []).slice();
        delete scheme.skillCards; delete scheme.weak.breakEffects;
      }
      for (const o of scheme.outcomes || []) {
        const kind = o.kind === 'var' ? 'var' : 'switch';
        need(project.has(kind, o.target), '方案「' + scheme.name + '」的轮次结果条件引用的' + (kind === 'var' ? '变量' : '开关') + ' #' + o.target + ' 不存在');
      }
      return scheme;
    }
    catch (error) {
      if (error instanceof UserError) throw error;
      throw new UserError('第 ' + (i + 1) + ' 套方案：' + error.message);
    }
  });
  const ids = new Set(), names = new Set();
  for (const s of schemes) {
    need(!ids.has(s.id), '两套方案的编号相同了，请重新新建其中一套');
    need(!names.has(s.name), '方案名称「' + s.name + '」重复了');
    ids.add(s.id); names.add(s.name);
  }
  return schemes;
}

function prepare(T, body, project) {
  const system = project.sys();
  need(Array.isArray(body?.schemes) && body.schemes.length <= rules.MAX_SCHEMES, '请提交正确的方案列表');
  for (const raw of body.schemes) {
    need(raw && typeof raw === 'object' && (!('loadout' in raw) || Array.isArray(raw.loadout)), '方案装配列表格式不正确');
    if (Array.isArray(raw.loadout)) {
      need(raw.loadout.every(c => c && ['enemy', 'player'].includes(c.owner) && ['turnStart', 'roundStart'].includes(c.when)), '请选择技能所属方和发动时机');
      need(Array.isArray(raw.weak?.breakSkillIds || []), '击破技能列表格式不正确');
    }
  }
  const migrated = Library.eventDraft(body.schemes, body.library ?? profileOf(system).library);
  const library = Library.validateLibrary(migrated.library);
  const schemes = sanitizeSchemes(migrated.schemes, system, project, library);
  compileEvents(T, schemes, new Set(project.listImages('pictures')), project, library);
  const enabled = body.enabled === true;
  need(!enabled || schemes.length > 0, '启用前请至少保存一套小游戏方案');
  return { enabled, library, schemes };
}

function setEnabled(ctx, enabled) {
  if (ctx.workDataDir && ctx.workDataDir()) return;
  // 先宿主后玩法：MZ 按 js/plugins.js 的顺序加载脚本，宿主必须先注册 RpgStudioMiniGames。
  Host.setEnabled(ctx, !!enabled || !!Host.used?.(ctx.project.sys()));
  ensureRuntimePlugin(ctx, { ENTRY: { ...ENTRY, status: !!enabled }, SOURCE });
}

// 市场「修复」玩法插件时，先把宿主脚本也补齐；事件里的 #小游戏 由宿主处理。
function ensureDependencies(ctx) {
  if (ctx.workDataDir && ctx.workDataDir()) return;
  Host.setEnabled(ctx, true);
}

function newScheme(schemes) {
  const next = Library.template();
  next.id = Math.max(0, ...schemes.map(s => Number(s.id) || 0)) + 1;
  const names = new Set(schemes.map(s => s.name));
  let name = next.name;
  for (let n = 2; names.has(name); n++) name = next.name + n;
  next.name = name;
  return next;
}

// 给编辑页/语法用的公开描述（动作、画面时机、查询、参数、宿主 API 示意）。
function descriptors() {
  return { tableLayers: true, skillEvents: true, buttonConditions: true, portraitRegions: true, regionIcons: true, hooks, types: Library.types, presets: Library.presets(), game: GAME_ID, names: GAME_NAMES, actions: ACTIONS, slots: SLOTS, queries: QUERIES, params: PARAMS };
}
function summary(scheme) {
  const shots = (scheme.screens || []).length, buttons = (scheme.screens || []).reduce((n, s) => n + (s.buttons || []).length, 0);
  return { id: scheme.id, name: scheme.name, opponent: scheme.opponent, screens: shots, buttons };
}

module.exports = { KEY, ENTRY, HOST_ENTRY, HOST_PLUGIN, SOURCE, PLUGIN_FILE, GAME_ID, GAME_NAMES, PARAMS, ACTIONS, SLOTS, QUERIES, rules, Library, prepare, profileOf, list, used, schemeOf, sanitizeSchemes, compileEvents, setEnabled, ensureDependencies, newScheme, descriptors, summary };
