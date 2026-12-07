'use strict';
const { BGM_LINE } = require('./audio-cues.js');

const HEAD = /^[#＃]\s*弹窗(?=$|[\s:：])/;
const ALIAS = /^[@＠]([^|｜\r\n@＠]+)$/;
const aliasOf = line => BGM_LINE.test(line) ? '' : ALIAS.exec(line)?.[1].trim() || '';
const valueScript = key => 'this.rpgStudioPopupValue(' + JSON.stringify(key) + ')';

function parsePopup(line) {
  const [head, alias] = line.split('\n');
  const [prompt, fallback, ...extra] = head.replace(HEAD, '').replace(/^[\s:：]+/, '').split(/[|｜]/).map(s => s.trim());
  if (!prompt || prompt.length > 120 || extra.length || (fallback != null && (!/^默认(?:\s+|$)/.test(fallback) || fallback.slice(2).trim().length > 120))) {
    throw new Error('弹窗写法示例 #弹窗 请输入主角名称 | 默认 林默');
  }
  if (alias && !aliasOf(alias)) throw new Error('请在弹窗下面写 @名称，用来引用玩家的输入');
  return { type: 'popup', prompt, key: alias ? aliasOf(alias) : prompt, fallback: fallback ? fallback.slice(2).trim() : '' };
}

function popupLine(args) {
  const { prompt, key, fallback } = args;
  return '#弹窗 ' + prompt + (fallback ? ' | 默认 ' + fallback : '') + (key && key !== prompt ? '\n@' + key : '');
}

function variableInput(c) {
  const p = c.parameters || [];
  if (c.code !== 122 || p[0] !== p[1] || p[2] !== 0 || p[3] !== 4) return '';
  const m = /^this\.rpgStudioPopupValue\((".*")\)$/.exec(String(p[4]));
  if (!m) return '';
  try { return JSON.parse(m[1]); } catch { return ''; }
}

module.exports = { HEAD, aliasOf, parsePopup, popupLine, valueScript, variableInput };
