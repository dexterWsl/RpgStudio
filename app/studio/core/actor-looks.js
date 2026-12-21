'use strict';
// 人物关联多个小人（造型 / 皮肤）：让同一个角色绑定不限数量的小人（可选头像），在剧情里用 #换装 人物 造型名 一行切换
//   存在 System.json.rpgStudioActorLooks[actorId]：
//     [{ name: '合宿', characterName: '$杏菜合宿', characterIndex: 0, faceName: '', faceIndex: 0 }, ...]
//   「默认」为保留名，永远映射 Actors.json[actorId] 上的默认行走图与头像。
const { need, int } = require('../lib/util.js');

const KEY = 'rpgStudioActorLooks';
const DEFAULT_NAME = '默认';
const MAX_LOOKS = 100;
const isBig = name => /^[!]*\$/.test(String(name || ''));

function validLookName(name) {
  const s = String(name || '').trim();
  return !!s && s.length <= 20 && !/\s/.test(s) && s !== DEFAULT_NAME && !Object.hasOwn(Object.prototype, s);
}

function normalizeLook(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name = String(raw.name || '').trim();
  const characterName = String(raw.characterName || '').trim();
  if (!validLookName(name) || !characterName) return null;
  const characterIndex = isBig(characterName) ? 0 : Math.max(0, Math.min(7, Number(raw.characterIndex) || 0));
  const faceName = String(raw.faceName || '').trim();
  const faceIndex = faceName ? Math.max(0, Math.min(7, Number(raw.faceIndex) || 0)) : 0;
  return { name, characterName, characterIndex, faceName, faceIndex };
}

function all(system) {
  const src = system && system[KEY];
  if (!src || typeof src !== 'object') return {};
  const out = {};
  for (const [idStr, arr] of Object.entries(src)) {
    if (!/^[1-9]\d*$/.test(idStr) || !Array.isArray(arr)) continue;
    const seen = new Set();
    const list = [];
    for (const raw of arr) {
      const look = normalizeLook(raw);
      if (!look || seen.has(look.name.toLowerCase())) continue;
      seen.add(look.name.toLowerCase());
      list.push(look);
      if (list.length >= MAX_LOOKS) break;
    }
    if (list.length) out[idStr] = list;
  }
  return out;
}

function listOf(system, actorId) {
  const id = Number(actorId);
  if (!(id > 0)) return [];
  return all(system)[String(id)] || [];
}

function findLook(system, actorId, name) {
  const want = String(name || '').trim();
  if (!want) return null;
  return listOf(system, actorId).find(item => item.name === want) || null;
}

function resolveLook(project, actorId, lookName) {
  const id = Number(actorId);
  const actor = (project.read('Actors.json') || [])[id];
  if (!actor) return null;
  const want = String(lookName || '').trim();
  if (!want || want === DEFAULT_NAME) {
    return {
      isDefault: true,
      name: DEFAULT_NAME,
      characterName: String(actor.characterName || ''),
      characterIndex: Number(actor.characterIndex) || 0,
      faceName: String(actor.faceName || ''),
      faceIndex: Number(actor.faceIndex) || 0,
    };
  }
  const hit = findLook(project.sys(), id, want);
  if (!hit) return null;
  return { isDefault: false, ...hit };
}

function saveLook(project, system, actorId, input = {}) {
  const id = int(actorId, '角色编号不对');
  const actor = (project.read('Actors.json') || [])[id];
  need(actor, '角色 ' + id + ' 不存在');

  const name = String(input.name || '').trim();
  need(validLookName(name), '造型名称需为 1～20 字、不含空格，且不能叫「默认」');
  const prevName = String(input.prevName || '').trim();
  const characterName = String(input.characterName || '').trim();
  need(characterName && project.findImage('characters', characterName), '行走图「' + characterName + '」不存在');
  const characterIndex = isBig(characterName) ? 0 : int(input.characterIndex || 0, '行走图编号不对');
  need(characterIndex >= 0 && characterIndex <= 7, '行走图编号只能是 0～7');

  const faceName = String(input.faceName || '').trim();
  let faceIndex = 0;
  if (faceName) {
    need(project.findImage('faces', faceName), '头像「' + faceName + '」不存在');
    faceIndex = int(input.faceIndex || 0, '头像编号不对');
    need(faceIndex >= 0 && faceIndex <= 7, '头像编号只能是 0～7');
  }

  const map = all(system);
  const key = String(id);
  const list = [...(map[key] || [])];
  const entry = { name, characterName, characterIndex, faceName, faceIndex };

  const targetIdx = prevName ? list.findIndex(x => x.name === prevName) : list.findIndex(x => x.name.toLowerCase() === name.toLowerCase());
  const dupIdx = list.findIndex((x, i) => i !== targetIdx && x.name.toLowerCase() === name.toLowerCase());
  need(dupIdx < 0, `这个人物已经有叫「${name}」的小人造型了`);

  if (targetIdx >= 0) {
    list[targetIdx] = entry;
  } else {
    need(list.length < MAX_LOOKS, `一个人物最多关联 ${MAX_LOOKS} 个小人造型`);
    list.push(entry);
  }
  map[key] = list;
  system[KEY] = map;
  return { look: entry, looks: list };
}

function deleteLook(system, actorId, name) {
  const id = int(actorId, '角色编号不对');
  const want = String(name || '').trim();
  need(want, '请指定要移除的造型名称');
  const map = all(system);
  const key = String(id);
  const list = [...(map[key] || [])];
  const idx = list.findIndex(x => x.name === want);
  need(idx >= 0, `找不到造型「${want}」`);
  list.splice(idx, 1);
  if (list.length) map[key] = list;
  else delete map[key];
  if (Object.keys(map).length) system[KEY] = map;
  else delete system[KEY];
  return { looks: list };
}

function summaryAll(project) {
  const sys = project.sys();
  const map = all(sys);
  const actors = (project.read('Actors.json') || []).filter(a => a && a.id > 0 && (String(a.name || '').trim() || a.characterName));
  return actors.map(a => ({
    id: a.id,
    name: String(a.name || '').trim() || ('角色 ' + a.id),
    defaultLook: {
      name: DEFAULT_NAME,
      characterName: String(a.characterName || ''),
      characterIndex: Number(a.characterIndex) || 0,
      faceName: String(a.faceName || ''),
      faceIndex: Number(a.faceIndex) || 0,
    },
    looks: map[String(a.id)] || [],
  }));
}

module.exports = {
  KEY,
  DEFAULT_NAME,
  MAX_LOOKS,
  validLookName,
  all,
  listOf,
  findLook,
  resolveLook,
  saveLook,
  deleteLook,
  summaryAll,
};
