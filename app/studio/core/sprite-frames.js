'use strict';
// 多帧行走图：打破 RPG Maker 原生 3 帧限制，支持任意 N 列 × 4 行（或 8 人图 4N 列 × 8 行）行走动画
//   存在 System.json.rpgStudioSpriteFrames[sheetName]：
//     { frames: 8, idle: 0, loop: 'cycle'|'pingpong', speed: 1 }
//   老的 3 帧图无需登记，保持 100% 原生运行。
const path = require('node:path');
const { need, int } = require('../lib/util.js');
const { ensureRuntimePlugin } = require('./runtime-plugin.js');

const ENTRY = { name: 'RpgStudio_SpriteFrames', status: true, description: 'rpgStudio 多帧行走图', parameters: {} };
const SOURCE = path.join(__dirname, '../web/sprite-frames-runtime.js');
const PLUGIN_FILE = `js/plugins/${ENTRY.name}.js`;
const KEY = 'rpgStudioSpriteFrames';
const MAX_FRAMES = 64;
const LOOPS = new Set(['cycle', 'pingpong']);
const isBig = name => /^[!]*\$/.test(String(name || ''));

function isDefaultSpec(spec) {
  return spec.frames === 3 && spec.idle === 1 && spec.loop === 'pingpong' && spec.speed === 1;
}

function normalizeSpec(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const frames = Number(raw.frames);
  if (!Number.isInteger(frames) || frames < 2 || frames > MAX_FRAMES) return null;
  const defaultIdle = frames === 3 ? 1 : 0;
  const idleRaw = raw.idle == null ? defaultIdle : Number(raw.idle);
  const idle = Number.isInteger(idleRaw) ? Math.max(0, Math.min(frames - 1, idleRaw)) : defaultIdle;
  const loop = LOOPS.has(raw.loop) ? raw.loop : (frames === 3 ? 'pingpong' : 'cycle');
  const speedRaw = raw.speed == null ? 1 : Number(raw.speed);
  const speed = Number.isFinite(speedRaw) ? Math.round(Math.max(0.25, Math.min(4, speedRaw)) * 100) / 100 : 1;
  return { frames, idle, loop, speed };
}

function all(system) {
  const src = system && system[KEY];
  if (!src || typeof src !== 'object') return {};
  const out = {};
  for (const [name, raw] of Object.entries(src)) {
    if (!name || Object.hasOwn(Object.prototype, name)) continue;
    const spec = normalizeSpec(raw);
    if (spec && !isDefaultSpec(spec)) out[name] = spec;
  }
  return out;
}

const used = system => Object.keys(all(system)).length > 0;
const of = (system, name) => all(system)[String(name || '')] || null;

function parseInput(input = {}) {
  const frames = int(input.frames ?? 3, '每行帧数须为整数');
  need(frames >= 2 && frames <= MAX_FRAMES, `每行帧数须在 2～${MAX_FRAMES} 之间`);
  const defaultIdle = frames === 3 ? 1 : 0;
  const idle = input.idle == null || input.idle === '' ? defaultIdle : int(input.idle, '站立帧须为整数');
  need(idle >= 0 && idle < frames, `站立帧须在 0～${frames - 1} 之间`);
  const loop = input.loop ? String(input.loop).trim() : (frames === 3 ? 'pingpong' : 'cycle');
  need(LOOPS.has(loop), '循环方式只能是顺播（cycle）或往返（pingpong）');
  const speed = input.speed == null || input.speed === '' ? 1 : Number(input.speed);
  need(Number.isFinite(speed) && speed >= 0.25 && speed <= 4, '步频倍率须在 0.25～4 之间');
  return { frames, idle, loop, speed: Math.round(speed * 100) / 100 };
}

function checkImageSize(name, width, height, frames) {
  const cols = isBig(name) ? frames : frames * 4;
  const rows = isBig(name) ? 4 : 8;
  need(width > 0 && height > 0 && width % cols === 0 && height % rows === 0,
    `${isBig(name) ? `单人 ${frames} 帧行走图` : `8 人 ${frames} 帧行走图`}要能切成 ${cols} 列 × ${rows} 行（当前 ${width}×${height}）`);
}

function setSheetFrames(ctx, system, name, input) {
  const sheetName = String(name || '').trim();
  need(sheetName, '行走图名称不能为空');
  const current = all(system);
  if (input == null) {
    delete current[sheetName];
  } else {
    const spec = parseInput(input);
    const size = ctx.project.imageSize('characters', sheetName);
    need(size, '找不到行走图：' + sheetName);
    checkImageSize(sheetName, size.w, size.h, spec.frames);
    if (isDefaultSpec(spec)) {
      delete current[sheetName];
    } else {
      ensureRuntimePlugin(ctx, { ENTRY, SOURCE });
      current[sheetName] = spec;
    }
  }
  if (Object.keys(current).length) system[KEY] = current;
  else delete system[KEY];
  return current;
}

function removeSheetFrames(system, name) {
  const current = all(system);
  if (!Object.hasOwn(current, name)) return false;
  delete current[name];
  if (Object.keys(current).length) system[KEY] = current;
  else delete system[KEY];
  return true;
}

module.exports = {
  ENTRY,
  SOURCE,
  PLUGIN_FILE,
  KEY,
  MAX_FRAMES,
  all,
  of,
  used,
  isBig,
  isDefaultSpec,
  normalizeSpec,
  parseInput,
  checkImageSize,
  setSheetFrames,
  removeSheetFrames,
};
