'use strict';

const VOICE_PREFIX = '<RpgStudioVoice> ';
const VOICE_SUFFIX = /([@＠]+)([^@＠\r\n]+)\.(?:ogg|org|m4a)[ \t]*$/i;
const BGM_LINE = /^[@＠]\s*音效(?:\s|$)/;

function validName(name) {
  return typeof name === 'string' && name.split('/').every(part =>
    part && part !== '.' && part !== '..' && !/[\\<>:"|?*\x00-\x1f]/.test(part));
}

function splitVoice(line) {
  const match = VOICE_SUFFIX.exec(line);
  if (!match || !validName(match[2].trim())) return { text: line, voice: '' };
  // 两个 @ 表示台词里本来就要显示 @文件名.ogg。
  if (match[1].length > 1) return { text: line.slice(0, match.index) + match[0].slice(1), voice: '' };
  return { text: line.slice(0, match.index).trimEnd(), voice: match[2].trim() };
}

function formatVoice(line, voice = '') {
  if (voice) return line + '@' + voice + '.ogg';
  const match = VOICE_SUFFIX.exec(line);
  return match && validName(match[2].trim())
    ? line.slice(0, match.index) + match[1][0] + match[0] : line;
}

const voiceCommand = (name, indent = 0) => ({ code: 108, indent, parameters: [VOICE_PREFIX + name] });
function voiceBefore(list, index) {
  if (!list) return '';
  const previous = list[index - 1], head = list[index], firstLine = list[index + 1];
  if (!previous || previous.code !== 108 || !head || head.code !== 101 || previous.indent !== head.indent || !firstLine || firstLine.code !== 401) return '';
  const comment = previous.parameters && previous.parameters[0];
  const name = typeof comment === 'string' && comment.startsWith(VOICE_PREFIX) ? comment.slice(VOICE_PREFIX.length) : '';
  return validName(name) && !/[@＠]/.test(name) ? name : '';
}

function parseBgm(line) {
  const value = line.replace(BGM_LINE, '').trim();
  const ending = /\s+结束$/.test(value);
  const name = (ending ? value.replace(/\s+结束$/, '') : value).replace(/\.(?:ogg|m4a|org)$/i, '');
  if (!validName(name) || value === '结束') throw new Error('背景音乐写成「@音效 曲名」或「@音效 曲名 结束」');
  return { type: 'sceneBgm', name, ending };
}

module.exports = { VOICE_PREFIX, BGM_LINE, validName, splitVoice, formatVoice, voiceCommand, voiceBefore, parseBgm };
