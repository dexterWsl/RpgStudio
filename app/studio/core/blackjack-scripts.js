'use strict';
// 沿用剧本解析器和原生变量指令。牌桌没有地图解释器，条件编译成数据树，不执行脚本文本。
const { need, UserError } = require('../lib/util.js');
const rules = require('../web/minigame-blackjack-runtime.js');
const hooks = {
  opening: '开局', roundStart: '每轮开始', enemySkill: '对手发动技能', playerSkill: '主角发动技能',
  playerDraw: '主角拿牌后', enemyDraw: '对手拿牌后',
  exposed: '弱点暴露', broken: '弱点击破', roundWin: '本轮赢', roundLose: '本轮输', roundPush: '本轮平',
  victory: '整局胜利', defeat: '整局失败', draw: '整局平局', abort: '中途退出',
};
function atom(params) {
  if (params[0] === 0 || (params[0] === 1 && params[2] === 0)) return params;
  const m = /^RpgStudioMiniGames\.query\("blackjack","(\w+)"\)(?: (>=|<=|===|!==|==|!=|>|<) (-?\d+))?$/.exec(params[1]);
  need(params[0] === 12 && m && rules.queryDef(m[1]), '条件请用开关、变量或「小游戏 21点」查询');
  const ops = { '===': 0, '==': 0, '>=': 1, '<=': 2, '>': 3, '<': 4, '!=': 5, '!==': 5 };
  return ['query', m[1], 0, m[2] ? Number(m[3]) : true, ops[m[2]] ?? 0];
}
// 仅在牌桌剧本中解释，避免把切换牌桌背景误当作地图事件。
function parseTableLine(line) {
  if (/^[#＃]\s*汗珠/.test(line)) {
    if (/^[#＃]\s*汗珠\s*关$/.test(line)) return { type: 'sweat', point: null };
    const xy = /^[#＃]\s*汗珠\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)$/.exec(line);
    need(xy && Number(xy[1]) <= 100 && Number(xy[2]) <= 100, '请写 #汗珠 横向百分比 纵向百分比（0～100），或 #汗珠 关');
    return { type: 'sweat', point: { x: Number(xy[1]), y: Number(xy[2]) } };
  }
  const layer = /^[#＃]\s*(背景|立绘)(?:[\s:：]+(.+))?$/.exec(line);
  if (layer) return { type: 'tableLayer', layer: layer[1], value: (layer[2] || '').trim() };
  if (!/^[#＃]\s*(?:发动|获得)?技能/.test(line)) return null;
  const actions = line.split(/(?=[#＃]\s*(?:发动|获得)?技能)/).map(part => {
    const m = /^[#＃]\s*(发动|获得)?技能[\s:：]+(.+)$/.exec(part.trim());
    need(m && m[2].trim(), '请写技能名称，例如 #发动技能 沉默');
    return { mode: m[1] === '获得' ? 'learn' : 'cast', name: m[2].trim() };
  });
  return { type: 'tableSkills', actions };
}
function layerCommand(it, images) {
  const { layer, value } = it;
  need(value, '请写 #' + layer + ' 图片名、隐藏或恢复');
  const key = layer === '背景' ? 'background' : 'portrait';
  if (value === '隐藏' || value === '恢复') return { code: 'layer', key, name: value === '隐藏' ? '' : null };
  const raw = key === 'portrait' && !images.has(value) && !images.has('立绘/' + value.replace(/\s+/, '_'))
    ? value.replace(/^切换\s+/, '') : value;
  const literal = /^"(.+)"$/.exec(raw);
  let name = literal ? literal[1] : raw;
  // 保留真实的全角文件名。输入法打出「图片２」时，也能找到「图片2」。
  if (!literal && !images.has(name)) {
    const ascii = name.replace(/[０-９]/g, digit => digit.normalize('NFKC'));
    if (images.has(ascii)) name = ascii;
  }
  if (!literal && key === 'portrait' && !images.has(name)) {
    const match = /^(\S+)(?:\s+(\S+))?$/.exec(raw);
    if (match) name = '立绘/' + match[1] + '_' + (match[2] || '默认');
  }
  need(images.has(name), '工程 img/pictures 中找不到' + layer + '「' + name + '」');
  return { code: 'layer', key, name };
}

function compileEvents(T, schemes, images, project, library) {
  const script = T.script;
  function groupsOf(condition) {
    return script.condGroups(condition, { strict: true }).map(g => g.map(atom));
  }
  function compile(src, where, hook) {
    let line;
    function branch(items, depth = 0) {
      need(depth <= 24, '条件嵌套请控制在 24 层以内');
      return items.flatMap(it => {
        line = it.line;
        if (it.type === 'sweat') return [{ code: 'sweat', point: it.point }];
        if (it.type === 'tableLayer') return [layerCommand(it, images)];
        if (it.type === 'tableSkills') return it.actions.map(({ mode, name }) => {
          const skill = library.skills.find(s => s.name === name);
          const ref = skill || library.effects.find(e => e.name === name);
          need(ref, '技能库和效果库中找不到「' + name + '」');
          return { code: 'skill', mode, source: skill ? 'skills' : 'effects', id: ref.id, hook };
        });
        if (it.type === 'if') {
          const groups = groupsOf(it.cond);
          return [{ code: 111, groups, yes: branch(it.then, depth + 1), no: branch(it.else || [], depth + 1) }];
        }
        if (it.type === 'say') {
          need(!/^[#＃]/.test(it.text), '无法识别的牌桌指令 ' + it.text);
          if (it.voice) need(project?.assetExists('audio', 'se', it.voice), '工程 audio/se 中找不到台词配音「' + it.voice + '」');
          const lines = [(it.speaker ? it.speaker + '：' : '') + it.text, ...(it.more || [])];
          need(lines.every(t => t.length <= 200), '单句台词请控制在 200 字以内');
          return lines.map((text, i) => ({ code: 401, text, voice: i ? '' : (it.voice || '') }));
        }
        if (it.type === 'clear') return [{ code: 235, name: it.name || '', order: it.order || 0 }];
        if (it.type === 'pic') need(images?.has(it.name), '工程 img/pictures 中找不到图片「' + it.name + '」');
        else if (it.type === 'wait') need(it.sec <= 60, '单次等待不能超过 60 秒');
        else if (it.type === 'switch' || it.type === 'var') {
          need(script.exists(it.type, it.id), '找不到指定的变量或开关');
          if (it.type === 'var') need(Number.isSafeInteger(Number(it.value)), '请填写整数');
        } else throw new Error('牌桌支持台词、#背景、#立绘、#汗珠、#图片、#清图、#等待、#如果、#变量、#开关、#发动技能 和 #获得技能');
        return script.scriptCommands([it]);
      });
    }
    try {
      const items = script.parseScript(src, { trackLines: true, parseExtension: parseTableLine });
      need(items.length, '请填写演出内容');
      return branch(items);
    } catch (error) {
      throw new UserError(where + (line ? '第 ' + line + ' 行' : '') + '：' + error.message);
    }
  }
  for (const scheme of schemes) {
    const where = '方案「' + scheme.name + '」';
    const scripts = {};
    for (const [key, draft] of Object.entries(scheme.scripts)) {
      need(Object.hasOwn(hooks, key), where + '不支持这个演出时机');
      const text = String(typeof draft === 'string' ? draft : draft?.text || '').trim();
      if (!text) continue;
      need(text.length <= 6000, where + hooks[key] + '演出请控制在 6000 字以内');
      scripts[key] = { text, list: compile(text, where + hooks[key], key) };
    }
    scheme.scripts = scripts;
    for (const screen of scheme.screens) {
      if (screen.enter) {
        const text = String(screen.enter.text || '').trim();
        need(text.length <= 6000, where + '画面「' + screen.name + '」演出请控制在 6000 字以内');
        if (text) {
          screen.enter = { text, list: compile(text, where + '画面「' + screen.name + '」') };
          screen.lines = [];
        } else delete screen.enter;
      }
      for (const [index, button] of screen.buttons.entries()) {
        const { bind, label } = button;
        const at = where + '画面「' + screen.name + '」' + (button.style === 'portrait' ? '立绘区域' : '按钮 ') + (index + 1) + '「' + label + '」';
        delete button.showGroups;
        if (button.showIf) {
          const condition = button.showIf.replace(/^(?:[#＃]\s*(?:如果|条件)|■\s*如果)[\s:：]*/, '');
          try { button.showGroups = groupsOf(condition); }
          catch (error) { throw new UserError(at + '的显示条件：' + error.message); }
        }
        if (bind.type === 'script') bind.list = compile(bind.text, at);
      }
    }
  }
  return schemes;
}
module.exports = { hooks, compileEvents };
