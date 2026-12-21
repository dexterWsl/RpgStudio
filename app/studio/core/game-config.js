'use strict';
// 游戏通用配置与鼠标光标内核：
//   - 存在 System.json[KEY] 中，随工程保存与导出，试玩与原游戏 100% 一致
//   - 事件页鼠标形状以无损注释 <RpgStudioCursor> 存于事件指令开头（RPG Maker 编辑器不会抹掉）
//   - 物品/装备/人物鼠标形状以备注标签 <RpgStudioCursor:xxx> / <RpgStudioUseCursor:xxx> 保存
//   - 素材默认鼠标形状存于 cursor.assetBindings["sub/name"]
const path = require('node:path');
const { need, int } = require('../lib/util.js');
const { ensureRuntimePlugin } = require('./runtime-plugin.js');

const ENTRY = {
  name: 'RpgStudio_GameConfig',
  status: true,
  description: 'rpgStudio 通用游戏配置与鼠标光标系统',
  parameters: {},
};
const SOURCE = path.join(__dirname, '../web/game-config-runtime.js');
const KEY = 'rpgStudioGameConfig';

// 内置光标预设：开箱即用，不需要额外图片也能立刻切换鼠标形状
const CURSOR_PRESETS = [
  { id: 'default', label: '默认箭头', kind: 'css' },
  { id: 'pointer', label: '小手点击', kind: 'css' },
  { id: 'crosshair', label: '十字准星', kind: 'css' },
  { id: 'none', label: '隐藏光标', kind: 'css' },
  { id: 'preset:talk', label: '对话气泡', kind: 'svg', hotX: 6, hotY: 26 },
  { id: 'preset:inspect', label: '放大镜调查', kind: 'svg', hotX: 12, hotY: 12 },
  { id: 'preset:pickup', label: '小手拾取', kind: 'svg', hotX: 14, hotY: 8 },
  { id: 'preset:door', label: '出入口 / 前往', kind: 'svg', hotX: 16, hotY: 16 },
  { id: 'preset:battle', label: '战斗交锋', kind: 'svg', hotX: 6, hotY: 6 },
  { id: 'preset:locked', label: '锁定 / 禁止', kind: 'svg', hotX: 16, hotY: 16 },
];
const PRESET_IDS = new Set(CURSOR_PRESETS.map(p => p.id));

const CURSOR_ROLES = [
  { key: 'defaultCursor', label: '默认鼠标形状', hint: '普通场景和空白处显示' },
  { key: 'hoverUi', label: '悬停菜单 / 按钮', hint: '选项、按钮和可点击界面' },
  { key: 'hoverTalk', label: '悬停可对话人物', hint: 'NPC 与含对话的事件' },
  { key: 'hoverInspect', label: '悬停可调查物件', hint: '普通地图调查事件' },
  { key: 'hoverPickup', label: '悬停可拾取道具', hint: '宝箱、拾取物品事件' },
  { key: 'hoverDoor', label: '悬停出入口 / 传送门', hint: '切图门与入口事件' },
  { key: 'hoverBattle', label: '悬停敌人 / 战斗', hint: '地图敌人与战斗事件' },
  { key: 'hoverDisabled', label: '悬停锁定物件', hint: '被锁住或暂不可交互的对象' },
];

// 常用原生术语映射（直接读写 System.json.terms，不动其他术语）
const TERM_FIELDS = [
  { key: 'level', group: 'basic', index: 0, label: '等级', fallback: '等级' },
  { key: 'hp', group: 'basic', index: 2, label: '生命（HP）', fallback: 'HP' },
  { key: 'mp', group: 'basic', index: 4, label: '魔力（MP）', fallback: 'MP' },
  { key: 'tp', group: 'basic', index: 6, label: '气力（TP）', fallback: 'TP' },
  { key: 'exp', group: 'basic', index: 8, label: '经验（EXP）', fallback: 'EXP' },
  { key: 'atk', group: 'params', index: 2, label: '攻击', fallback: '攻击' },
  { key: 'def', group: 'params', index: 3, label: '防御', fallback: '防御' },
  { key: 'mat', group: 'params', index: 4, label: '魔攻', fallback: '魔攻' },
  { key: 'mdf', group: 'params', index: 5, label: '魔防', fallback: '魔防' },
  { key: 'agi', group: 'params', index: 6, label: '敏捷', fallback: '敏捷' },
  { key: 'luk', group: 'params', index: 7, label: '幸运', fallback: '幸运' },
  { key: 'newGame', group: 'commands', index: 16, label: '标题「新游戏」', fallback: '新游戏' },
  { key: 'continueGame', group: 'commands', index: 17, label: '标题「继续」', fallback: '继续' },
  { key: 'options', group: 'commands', index: 18, label: '标题「选项」', fallback: '选项' },
  { key: 'save', group: 'commands', index: 9, label: '菜单「保存」', fallback: '保存' },
  { key: 'escape', group: 'commands', index: 1, label: '战斗「逃跑」', fallback: '逃跑' },
];

function defaultConfig() {
  return {
    cursor: {
      enabled: false,
      defaultCursor: 'default',
      hoverUi: 'pointer',
      hoverTalk: 'preset:talk',
      hoverInspect: 'preset:inspect',
      hoverPickup: 'preset:pickup',
      hoverDoor: 'preset:door',
      hoverBattle: 'preset:battle',
      hoverDisabled: 'preset:locked',
      showHoverLabel: false,
      hoverGlow: false,
      destinationStyle: 'default', // 'default' | 'ring' | 'none'
      customs: [],                 // [{ id, name, image, hotX, hotY, size }]
      assetBindings: {},           // { "pictures/xxx": "preset:inspect", "characters/Chest": "preset:pickup" }
    },
    controls: {
      wasdMove: false,
      clickToMove: true,
      alwaysDashDefault: false,
      playerSpeed: 4,
    },
    display: {
      pixelated: false,
      characterShadow: false,
      autoWordWrap: false,
      messageBackground: -1, // -1 保持原样 | 0 窗口 | 1 暗化 | 2 透明
      messagePosition: -1,   // -1 保持原样 | 0 上 | 1 中 | 2 下
      textSpeed: 0,          // 0 引擎默认 | 1 慢 | 2 标准 | 3 快 | 4 瞬显
    },
    audio: {
      bgmVolume: 100,
      bgsVolume: 100,
      meVolume: 100,
      seVolume: 100,
      textBlipSe: '',
      textBlipVolume: 45,
      textBlipPitch: 105,
      textBlipInterval: 3,
    },
    save: {
      maxSavefiles: 20,
    },
  };
}

const clamp = (v, min, max, fallback) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
};

function sanitizeCursorValue(val, customIds, allowEmpty = false) {
  const s = String(val == null ? '' : val).trim().slice(0, 80);
  if (!s) return allowEmpty ? '' : 'default';
  if (PRESET_IDS.has(s)) return s;
  if (s.startsWith('custom:')) {
    const cid = s.slice(7);
    if (/^[a-zA-Z0-9_-]{1,40}$/.test(cid) && (!customIds || customIds.has(cid))) return s;
  }
  return allowEmpty ? '' : 'default';
}

function normalizeCustomCursor(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  const image = String(raw.image || '').trim().slice(0, 120);
  if (!id || !image || image.includes('..') || image.includes('\\')) return null;
  const name = String(raw.name || id).trim().slice(0, 40) || id;
  const size = clamp(raw.size, 16, 64, 32);
  const hotX = clamp(raw.hotX, 0, size - 1, 0);
  const hotY = clamp(raw.hotY, 0, size - 1, 0);
  return { id, name, image, hotX, hotY, size };
}

function normalizeConfig(raw, base = defaultConfig()) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const b = base || defaultConfig();
  const cSrc = src.cursor && typeof src.cursor === 'object' ? src.cursor : {};
  const rawCustoms = Array.isArray(cSrc.customs) ? cSrc.customs : b.cursor.customs;
  const customs = [];
  const seenCustom = new Set();
  for (const item of rawCustoms || []) {
    const norm = normalizeCustomCursor(item);
    if (norm && !seenCustom.has(norm.id)) {
      seenCustom.add(norm.id);
      customs.push(norm);
    }
  }
  const rawBindings = cSrc.assetBindings && typeof cSrc.assetBindings === 'object' ? cSrc.assetBindings : b.cursor.assetBindings;
  const assetBindings = {};
  for (const [k, v] of Object.entries(rawBindings || {})) {
    const key = String(k || '').trim().slice(0, 180);
    if (!key || key.includes('..') || !key.includes('/')) continue;
    const cv = sanitizeCursorValue(v, seenCustom, true);
    if (cv) assetBindings[key] = cv;
  }
  const cursor = {
    enabled: cSrc.enabled !== undefined ? !!cSrc.enabled : !!b.cursor.enabled,
    defaultCursor: sanitizeCursorValue(cSrc.defaultCursor ?? b.cursor.defaultCursor, seenCustom, false),
    hoverUi: sanitizeCursorValue(cSrc.hoverUi ?? b.cursor.hoverUi, seenCustom, false),
    hoverTalk: sanitizeCursorValue(cSrc.hoverTalk ?? b.cursor.hoverTalk, seenCustom, false),
    hoverInspect: sanitizeCursorValue(cSrc.hoverInspect ?? b.cursor.hoverInspect, seenCustom, false),
    hoverPickup: sanitizeCursorValue(cSrc.hoverPickup ?? b.cursor.hoverPickup, seenCustom, false),
    hoverDoor: sanitizeCursorValue(cSrc.hoverDoor ?? b.cursor.hoverDoor, seenCustom, false),
    hoverBattle: sanitizeCursorValue(cSrc.hoverBattle ?? b.cursor.hoverBattle, seenCustom, false),
    hoverDisabled: sanitizeCursorValue(cSrc.hoverDisabled ?? b.cursor.hoverDisabled, seenCustom, false),
    showHoverLabel: cSrc.showHoverLabel !== undefined ? !!cSrc.showHoverLabel : !!b.cursor.showHoverLabel,
    hoverGlow: cSrc.hoverGlow !== undefined ? !!cSrc.hoverGlow : !!b.cursor.hoverGlow,
    destinationStyle: ['default', 'ring', 'none'].includes(cSrc.destinationStyle) ? cSrc.destinationStyle : b.cursor.destinationStyle,
    customs,
    assetBindings,
  };

  const ctrlSrc = src.controls && typeof src.controls === 'object' ? src.controls : {};
  const controls = {
    wasdMove: ctrlSrc.wasdMove !== undefined ? !!ctrlSrc.wasdMove : !!b.controls.wasdMove,
    clickToMove: ctrlSrc.clickToMove !== undefined ? !!ctrlSrc.clickToMove : b.controls.clickToMove !== false,
    alwaysDashDefault: ctrlSrc.alwaysDashDefault !== undefined ? !!ctrlSrc.alwaysDashDefault : !!b.controls.alwaysDashDefault,
    playerSpeed: clamp(ctrlSrc.playerSpeed ?? b.controls.playerSpeed, 1, 6, 4),
  };

  const dispSrc = src.display && typeof src.display === 'object' ? src.display : {};
  const display = {
    pixelated: dispSrc.pixelated !== undefined ? !!dispSrc.pixelated : !!b.display.pixelated,
    characterShadow: dispSrc.characterShadow !== undefined ? !!dispSrc.characterShadow : !!b.display.characterShadow,
    autoWordWrap: dispSrc.autoWordWrap !== undefined ? !!dispSrc.autoWordWrap : !!b.display.autoWordWrap,
    messageBackground: clamp(dispSrc.messageBackground ?? b.display.messageBackground, -1, 2, -1),
    messagePosition: clamp(dispSrc.messagePosition ?? b.display.messagePosition, -1, 2, -1),
    textSpeed: clamp(dispSrc.textSpeed ?? b.display.textSpeed, 0, 4, 0),
  };

  const audSrc = src.audio && typeof src.audio === 'object' ? src.audio : {};
  const audio = {
    bgmVolume: clamp(audSrc.bgmVolume ?? b.audio.bgmVolume, 0, 100, 100),
    bgsVolume: clamp(audSrc.bgsVolume ?? b.audio.bgsVolume, 0, 100, 100),
    meVolume: clamp(audSrc.meVolume ?? b.audio.meVolume, 0, 100, 100),
    seVolume: clamp(audSrc.seVolume ?? b.audio.seVolume, 0, 100, 100),
    textBlipSe: String(audSrc.textBlipSe ?? b.audio.textBlipSe ?? '').trim().slice(0, 120),
    textBlipVolume: clamp(audSrc.textBlipVolume ?? b.audio.textBlipVolume, 5, 100, 45),
    textBlipPitch: clamp(audSrc.textBlipPitch ?? b.audio.textBlipPitch, 50, 150, 105),
    textBlipInterval: clamp(audSrc.textBlipInterval ?? b.audio.textBlipInterval, 1, 10, 3),
  };

  const saveSrc = src.save && typeof src.save === 'object' ? src.save : {};
  const save = {
    maxSavefiles: clamp(saveSrc.maxSavefiles ?? b.save.maxSavefiles, 4, 99, 20),
  };

  return { cursor, controls, display, audio, save };
}

function readConfig(system) {
  return normalizeConfig(system && system[KEY], defaultConfig());
}

function needsPlugin(cfg) {
  if (!cfg) return false;
  const c = cfg.cursor || {}, k = cfg.controls || {}, d = cfg.display || {}, a = cfg.audio || {}, s = cfg.save || {};
  if (c.enabled || c.defaultCursor !== 'default' || c.destinationStyle !== 'default' || c.showHoverLabel || c.hoverGlow) return true;
  if ((c.customs && c.customs.length) || (c.assetBindings && Object.keys(c.assetBindings).length)) return true;
  if (k.wasdMove || k.clickToMove === false || k.alwaysDashDefault || k.playerSpeed !== 4) return true;
  if (d.pixelated || d.characterShadow || d.autoWordWrap || d.messageBackground >= 0 || d.messagePosition >= 0 || d.textSpeed > 0) return true;
  if (a.bgmVolume !== 100 || a.bgsVolume !== 100 || a.meVolume !== 100 || a.seVolume !== 100 || !!a.textBlipSe) return true;
  if (s.maxSavefiles !== 20) return true;
  return false;
}

const used = system => !!system?.[KEY] && needsPlugin(readConfig(system));

function activate(ctx, system) {
  if (!system) return;
  try {
    ensureRuntimePlugin(ctx, { ENTRY, SOURCE });
  } catch {
    // 兼容仅含 data/ 目录的轻量测试工程（无 js/plugins.js 时仅写 System.json，不阻断编辑）
  }
}

// =====================================================================
// 事件页无损鼠标形状注释：◆ ：<RpgStudioCursor> preset:inspect
// =====================================================================
const CURSOR_MARK = '<RpgStudioCursor>';
const isPageCursor = c => !!c && c.code === 108 && String((c.parameters || [])[0] || '').startsWith(CURSOR_MARK);

function getPageCursor(list) {
  const c = (list || []).find(isPageCursor);
  return c ? String(c.parameters[0]).slice(CURSOR_MARK.length).trim().slice(0, 80) : '';
}

function setPageCursor(list, cursorValue) {
  list = list || [];
  const text = String(cursorValue == null ? '' : cursorValue).trim().slice(0, 80);
  for (let i = list.length - 1; i >= 0; i--) if (isPageCursor(list[i])) list.splice(i, 1);
  if (text) {
    // 紧跟在 <RpgStudioMark> 之后或列表最前面，保持注释整洁
    const insertAt = list[0] && list[0].code === 108 && String(list[0].parameters?.[0] || '').startsWith('<RpgStudioMark>') ? 1 : 0;
    list.splice(insertAt, 0, { code: 108, indent: 0, parameters: [CURSOR_MARK + ' ' + text] });
  }
  return text;
}

function setAllPagesCursor(pages, cursorValue) {
  for (const pg of pages || []) if (pg && pg.list) setPageCursor(pg.list, cursorValue);
  return String(cursorValue == null ? '' : cursorValue).trim().slice(0, 80);
}

// =====================================================================
// 物品 / 装备 / 人物备注鼠标形状：<RpgStudioCursor:xxx> / <RpgStudioUseCursor:xxx>
// =====================================================================
const NOTE_CURSOR_RE = /(?:\r?\n)?<RpgStudioCursor:\s*([^\r\n>]{1,80})\s*>/g;
const NOTE_USE_CURSOR_RE = /(?:\r?\n)?<RpgStudioUseCursor:\s*([^\r\n>]{1,80})\s*>/g;

function readNoteCursor(note) {
  const matches = [...String(note || '').matchAll(NOTE_CURSOR_RE)];
  return matches.length ? matches[matches.length - 1][1].trim() : '';
}
const stripNoteCursor = note => String(note || '').replace(NOTE_CURSOR_RE, '');
function writeNoteCursor(note, value) {
  const clean = stripNoteCursor(note);
  const v = String(value == null ? '' : value).trim().slice(0, 80);
  if (!v) return clean;
  return [clean, `<RpgStudioCursor:${v}>`].filter(Boolean).join('\n');
}

function readNoteUseCursor(note) {
  const matches = [...String(note || '').matchAll(NOTE_USE_CURSOR_RE)];
  return matches.length ? matches[matches.length - 1][1].trim() : '';
}
const stripNoteUseCursor = note => String(note || '').replace(NOTE_USE_CURSOR_RE, '');
function writeNoteUseCursor(note, value) {
  const clean = stripNoteUseCursor(note);
  const v = String(value == null ? '' : value).trim().slice(0, 80);
  if (!v) return clean;
  return [clean, `<RpgStudioUseCursor:${v}>`].filter(Boolean).join('\n');
}

// 统一返回可供工作台所有下拉/弹窗使用的鼠标形状列表（预设 + 当前工程自定义光标）
function cursorOptions(system) {
  const cfg = readConfig(system);
  const presets = CURSOR_PRESETS.map(p => ({ ...p }));
  const customs = cfg.cursor.customs.map(c => ({
    id: 'custom:' + c.id,
    label: c.name,
    kind: 'custom',
    image: c.image,
    hotX: c.hotX,
    hotY: c.hotY,
    size: c.size,
  }));
  return { presets, customs, all: [...presets, ...customs] };
}

function readTerms(system) {
  const terms = (system && system.terms) || {};
  const out = {};
  for (const f of TERM_FIELDS) {
    const arr = Array.isArray(terms[f.group]) ? terms[f.group] : [];
    out[f.key] = arr[f.index] != null ? String(arr[f.index]) : f.fallback;
  }
  return out;
}

function writeTerms(system, patch) {
  if (!patch || typeof patch !== 'object') return;
  system.terms = system.terms || {};
  for (const f of TERM_FIELDS) {
    if (patch[f.key] === undefined) continue;
    const val = String(patch[f.key] ?? '').trim().slice(0, 24);
    if (!Array.isArray(system.terms[f.group])) system.terms[f.group] = [];
    while (system.terms[f.group].length <= f.index) system.terms[f.group].push('');
    system.terms[f.group][f.index] = val || f.fallback;
  }
}

module.exports = {
  ENTRY,
  SOURCE,
  KEY,
  CURSOR_PRESETS,
  CURSOR_ROLES,
  TERM_FIELDS,
  CURSOR_MARK,
  defaultConfig,
  normalizeConfig,
  normalizeCustomCursor,
  sanitizeCursorValue,
  readConfig,
  needsPlugin,
  used,
  activate,
  isPageCursor,
  getPageCursor,
  setPageCursor,
  setAllPagesCursor,
  readNoteCursor,
  stripNoteCursor,
  writeNoteCursor,
  readNoteUseCursor,
  stripNoteUseCursor,
  writeNoteUseCursor,
  cursorOptions,
  readTerms,
  writeTerms,
};
