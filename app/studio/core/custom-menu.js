'use strict';
const path = require('node:path');
const { createHash } = require('node:crypto');
const { END, int, need, UserError } = require('../lib/util.js');
const { ensureRuntimePlugin } = require('./runtime-plugin.js');

const KEY = 'rpgStudioCustomMenu';
const ENTRY = { name: 'RpgStudio_CustomMenu', status: true, description: 'rpgStudio 自定义界面', parameters: {} };
const PLUGIN_FILE = 'js/plugins/' + ENTRY.name + '.js';
const SOURCE = path.join(__dirname, '../web/custom-menu-runtime.js');
const NATIVE = { item: '物品', skill: '技能', equip: '装备', status: '状态', formation: '整队', options: '设置', save: '存档', gameEnd: '结束游戏', original: '原生菜单' };
const TYPES = ['button', 'label', 'image', 'list'];
const OPERATORS = ['=', '>=', '<=', '>', '<', '!='];
const used = system => system?.[KEY]?.enabled === true;
const revision = system => createHash('sha256').update(JSON.stringify(system?.[KEY] ?? null)).digest('hex');

function screenOf(system) {
  const a = system?.advanced || {};
  const axis = (value, fallback) => Math.max(1, (Number(value) || fallback) - 8);
  return { width: axis(a.uiAreaWidth, 816), height: axis(a.uiAreaHeight, 624) };
}

function profileOf(system) {
  const saved = system?.[KEY];
  if (saved?.version === 1 && Number.isInteger(saved.width) && saved.width > 0 && Number.isInteger(saved.height) && saved.height > 0 &&
      Array.isArray(saved.pages) && saved.pages.some(page => page?.id === saved.root) && saved.pages.every(page =>
        idOf(page?.id) && Array.isArray(page.widgets) && page.widgets.every(widget => idOf(widget?.id) && TYPES.includes(widget.type)))) return saved;
  const { width, height } = screenOf(system);
  const w = Math.round(width * 0.32), h = Math.round(height * 0.13);
  const widgets = Object.entries(NATIVE).slice(0, 8).map(([target, text], i) => ({
    id: target, type: 'button', text, x: Math.round(width * (0.15 + i % 2 * 0.38)), y: Math.round(height * (0.19 + Math.floor(i / 2) * 0.16)),
    w, h, color: '#ffffff', fill: '#26364a', radius: 10, size: Math.max(12, Math.min(26, Math.round(height * 0.04))), action: { kind: 'native', target },
  }));
  return { version: 1, enabled: false, width, height, root: 'main', pages: [{ id: 'main', title: '主菜单', color: '#101923', background: '', widgets }] };
}

const trim = (value, max) => String(value ?? '').trim().slice(0, max);
const idOf = value => typeof value === 'string' && /^[\w-]{1,48}$/.test(value) ? value : '';
const colorOf = (value, fallback) => /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
function commandLists(system) {
  const pages = system?.[KEY]?.pages;
  if (!used(system) || !Array.isArray(pages)) return [];
  return pages.flatMap(page => (Array.isArray(page?.widgets) ? page.widgets : []).filter(widget => Array.isArray(widget?.action?.list))
    .map(widget => ({ scope: 'custom-menu:' + page.id + ':' + widget.id, list: widget.action.list })));
}

function compileAction(T, text) {
  const source = String(text ?? '').trim();
  need(source && source.length <= 16000, '请填写按钮写法（最多 16000 字）');
  const items = T.script.parseScript(source, { trackLines: true });
  need(items.length, '请填写至少一条指令');
  const lines = source.split(/\r?\n/);
  function validate(block) {
    for (const it of block) {
      const prefix = it.line ? `第 ${it.line} 行 · ` : '';
      const raw = (lines[it.line - 1] || '').replace(/^[\s│]*/, '').replace(/^[#＃]\d+\s+/, '');
      need(it.type !== 'say' || !/^[#＃■]/.test(raw), prefix + '看不懂这条写法');
      need(!['selfsw', 'erase'].includes(it.type) && !(it.type === 'balloon' && it.target === 0) && !['本事件', '这个人'].includes(it.who),
        prefix + '按钮没有「本事件」，请写主角或明确的事件名');
      const kind = { var: 'var', switch: 'switch', item: 'item', transfer: 'map' }[it.type];
      if (kind) need(T.script.exists(kind, it.type === 'transfer' ? it.map : it.id), prefix + '找不到这条指令引用的' + ({ var: '变量', switch: '开关', item: '物品', map: '地图' })[kind]);
      if (it.type === 'var') need(Number.isSafeInteger(it.value), prefix + '变量值超出安全整数范围');
      if (it.type === 'if') { validate(it.then); if (it.else) validate(it.else); }
      if (it.type === 'choice') { it.branches.forEach(validate); if (it.cancel) validate(it.cancel); }
    }
  }
  validate(items);
  let line;
  let list;
  try { list = [...T.script.scriptCommands(items, { onLine: n => { line = n; } }), END()]; }
  catch (error) { throw new UserError((line ? `第 ${line} 行 · ` : '') + error.message); }
  need(list.length > 1, '这段写法没有可执行的指令');
  const problem = T.validator.checkList(list).find(issue => issue.level === 'error');
  if (problem) throw new UserError(problem.msg);
  return { kind: 'script', text: source, mode: items.every(it => it.type === 'switch' || it.type === 'var') ? 'menu' : 'map', list };
}

function parseProfile(body, project, T) {
  need(typeof body?.enabled === 'boolean', '请选择插件是否启用');
  const width = int(body.width), height = int(body.height);
  need(width > 0 && height > 0 && width <= 8192 && height <= 8192, '画布尺寸无效');
  need(Array.isArray(body.pages) && body.pages.length > 0 && body.pages.length <= 32, '界面需有 1～32 页');
  const pageIds = new Set(body.pages.map(page => idOf(page?.id)));
  need(pageIds.size === body.pages.length && !pageIds.has('') && pageIds.has(body.root), '页面编号或主菜单无效');
  const pictureExtensions = new Map();

  function picture(value) {
    const name = trim(value, 240).replace(/\\/g, '/');
    if (!name) return '';
    const file = project.findImage('pictures', name);
    need(file, '找不到图片「' + name + '」');
    const extension = path.extname(file).toLowerCase();
    if (extension !== '.png' && extension !== '.png_') {
      need(!project.sys().hasEncryptedImages && ['.jpg', '.jpeg', '.webp'].includes(extension), '请通过「导入素材」将「' + name + '」导入为此工程的 PNG 图片');
      pictureExtensions.set(name, extension);
    }
    return name;
  }
  function dataId(kind, value) {
    const id = int(value);
    need(project.has(kind, id), '找不到' + (kind === 'var' ? '变量' : '开关') + ' ' + id);
    return id;
  }
  function condition(c) {
    if (!c) return null;
    if (c.kind === 'switch') return { kind: 'switch', id: dataId('switch', c.id), on: c.on !== false };
    need(c.kind === 'var' && OPERATORS.includes(c.op) && Number.isSafeInteger(c.value), '变量条件需要比较符号和整数');
    return { kind: 'var', id: dataId('var', c.id), op: c.op, value: c.value };
  }
  function action(a) {
    if (a?.kind === 'script') return compileAction(T, a.text);
    if (a?.kind === 'page') {
      need(pageIds.has(a.target), '请选择有效的目标页面');
      return { kind: 'page', target: a.target };
    }
    if (a?.kind === 'back') return { kind: 'back' };
    need(a?.kind === 'native' && Object.hasOwn(NATIVE, a.target), '请选择按钮动作');
    return { kind: 'native', target: a.target };
  }

  const pages = body.pages.map(page => {
    const title = trim(page.title, 80) || '未命名页面';
    need(Array.isArray(page.widgets) && page.widgets.length <= 64, '「' + title + '」最多放 64 个组件');
    const ids = new Set();
    const widgets = page.widgets.map((row, index) => {
      const text = trim(row?.text, 360);
      try {
        const id = idOf(row?.id);
        need(id && !ids.has(id) && TYPES.includes(row.type), '组件编号或类型无效');
        ids.add(id);
        const x = int(row.x), y = int(row.y), w = int(row.w), h = int(row.h);
        need(x >= 0 && y >= 0 && w >= 1 && h >= 1 && x + w <= width && y + h <= height, '组件超出画布');
        const size = Math.min(100, Math.max(8, Number(row.size) || 22));
        const widget = { id, type: row.type, x, y, w, h, text, size, color: colorOf(row.color, '#ffffff'), visible: condition(row.visible) };
        if (row.type === 'image') widget.image = picture(row.image);
        if (row.type === 'label') widget.variable = Number(row.variable) ? dataId('var', row.variable) : 0;
        if (row.type === 'button') Object.assign(widget, {
          action: action(row.action), available: condition(row.available), image: picture(row.image),
          fill: colorOf(row.fill, '#26364a'), radius: Math.max(0, Math.min(40, Number(row.radius) || 0)),
        });
        if (row.type === 'list') {
          need(Array.isArray(row.entries) && row.entries.length <= 100, '列表最多有 100 个条目');
          widget.entries = row.entries.map((entry, i) => ({ text: trim(entry?.text, 100) || '条目 ' + (i + 1),
            detail: trim(entry?.detail, 1500), image: picture(entry?.image), condition: condition(entry?.condition) }));
          widget.fill = colorOf(row.fill, '#26364a');
        }
        return widget;
      } catch (error) { throw new UserError(`「${title}」的「${text.slice(0, 32) || '组件 ' + (index + 1)}」 · ${error.message}`); }
    });
    return { id: page.id, title, color: colorOf(page.color, '#101923'), background: picture(page.background), widgets };
  });
  return { version: 1, enabled: body.enabled, width, height, root: body.root, pages,
    ...(pictureExtensions.size && { pictureExtensions: Object.fromEntries(pictureExtensions) }) };
}

function setEnabled(ctx, enabled) { ensureRuntimePlugin(ctx, { ENTRY: { ...ENTRY, status: enabled }, SOURCE }); }

module.exports = { KEY, ENTRY, SOURCE, PLUGIN_FILE, NATIVE, OPERATORS, used, revision, profileOf, parseProfile, compileAction, commandLists, setEnabled };
