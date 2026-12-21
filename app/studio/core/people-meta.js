'use strict';
// 人物菜单标签与阵营元数据：区分主要人物（黄色五角星收藏置顶）、NPC 阵营分组与自定义标签
//   存在工程设置 settings.peopleMeta 中（新建工程随 rpgstudio.json 走，导入工程存在编辑器 settings.json）
//   结构：
//     {
//       factions: [{ id, name, color }],
//       items: { "a1": { role: 'main'|'npc'|'', faction: factionId, tags: [...] }, "s:店长": { ... } }
//     }
const crypto = require('crypto');
const { need } = require('../lib/util.js');

const ROLES = new Set(['', 'main', 'npc']);
const FACTION_COLORS = [
  '#5aa9e6', '#f2c14e', '#e48fb6', '#5fc98a', '#b39ddb',
  '#68c3cf', '#e6955a', '#e5757e', '#8ea4c8', '#a8d672',
];
const MAX_FACTIONS = 50;
const MAX_TAGS = 10;

function cleanColor(color, fallback = FACTION_COLORS[0]) {
  const s = String(color || '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toLowerCase() : fallback;
}

function cleanRole(role) {
  const r = String(role || '').trim().toLowerCase();
  return ROLES.has(r) ? r : '';
}

function cleanTags(tags) {
  if (!Array.isArray(tags)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of tags) {
    const t = String(raw || '').trim().replace(/\s+/g, ' ').slice(0, 16);
    if (!t || seen.has(t.toLowerCase())) continue;
    seen.add(t.toLowerCase());
    out.push(t);
    if (out.length >= MAX_TAGS) break;
  }
  return out;
}

function validPersonKey(key) {
  const k = String(key || '').trim();
  return /^a\d+$/.test(k) || (k.startsWith('s:') && k.length > 2 && k.length <= 120);
}

function normalizeMeta(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const factions = [];
  const factionIds = new Set();
  const factionNames = new Set();
  for (const f of Array.isArray(src.factions) ? src.factions : []) {
    if (!f || typeof f !== 'object') continue;
    const name = String(f.name || '').trim().replace(/\s+/g, ' ').slice(0, 24);
    const id = String(f.id || '').trim().slice(0, 40);
    if (!name || !id || factionIds.has(id) || factionNames.has(name.toLowerCase())) continue;
    factionIds.add(id);
    factionNames.add(name.toLowerCase());
    factions.push({ id, name, color: cleanColor(f.color, FACTION_COLORS[factions.length % FACTION_COLORS.length]) });
    if (factions.length >= MAX_FACTIONS) break;
  }
  const items = {};
  const rawItems = src.items && typeof src.items === 'object' ? src.items : {};
  for (const [rawKey, entry] of Object.entries(rawItems)) {
    if (!entry || typeof entry !== 'object' || !validPersonKey(rawKey)) continue;
    const key = rawKey.trim();
    const role = cleanRole(entry.role);
    const faction = factionIds.has(String(entry.faction || '')) ? String(entry.faction) : '';
    const tags = cleanTags(entry.tags);
    if (!role && !faction && !tags.length) continue;
    items[key] = { role, faction, tags };
  }
  return { factions, items };
}

function readPeopleMeta(settingsFn) {
  const s = typeof settingsFn === 'function' ? settingsFn() : settingsFn;
  return normalizeMeta(s && s.peopleMeta);
}

function viewPeopleMeta(meta) {
  return { factions: meta.factions, items: meta.items, colors: FACTION_COLORS };
}

function savePeopleMeta(settingsFn, saveSettingsFn, mutate) {
  const meta = readPeopleMeta(settingsFn);
  const ret = mutate(meta);
  const cleaned = normalizeMeta(meta);
  const empty = !cleaned.factions.length && !Object.keys(cleaned.items).length;
  saveSettingsFn({ peopleMeta: empty ? null : cleaned });
  return { meta: cleaned, result: ret };
}

function setPersonMeta(meta, key, patch = {}) {
  const k = String(key || '').trim();
  need(validPersonKey(k), '人物标识不对');
  const cur = meta.items[k] ? { ...meta.items[k], tags: [...(meta.items[k].tags || [])] } : { role: '', faction: '', tags: [] };
  if (patch.role !== undefined) {
    const r = String(patch.role || '').trim().toLowerCase();
    need(ROLES.has(r), '定位只能是主要人物、NPC 或未分类');
    cur.role = r;
  }
  if (patch.faction !== undefined) {
    const fid = String(patch.faction || '').trim();
    if (fid) need(meta.factions.some(f => f.id === fid), '找不到这个阵营');
    cur.faction = fid;
  }
  if (patch.tags !== undefined) {
    need(Array.isArray(patch.tags), '标签格式不对');
    cur.tags = cleanTags(patch.tags);
  }
  if (Array.isArray(patch.addTags) && patch.addTags.length) {
    cur.tags = cleanTags([...cur.tags, ...patch.addTags]);
  }
  if (Array.isArray(patch.removeTags) && patch.removeTags.length) {
    const drop = new Set(patch.removeTags.map(t => String(t || '').trim().toLowerCase()).filter(Boolean));
    cur.tags = cur.tags.filter(t => !drop.has(t.toLowerCase()));
  }
  if (!cur.role && !cur.faction && !cur.tags.length) {
    delete meta.items[k];
    return { key: k, item: null };
  }
  meta.items[k] = cur;
  return { key: k, item: cur };
}

function batchSetPeopleMeta(meta, keys, patch = {}) {
  need(Array.isArray(keys) && keys.length, '请至少选一个人物');
  need(keys.length <= 500, '一次最多批量修改 500 个人物');
  let updated = 0;
  for (const rawKey of keys) {
    setPersonMeta(meta, rawKey, patch);
    updated++;
  }
  return { updated };
}

function upsertFaction(meta, input = {}) {
  const name = String(input.name || '').trim().replace(/\s+/g, ' ').slice(0, 24);
  need(name, '给阵营起个名字');
  const id = String(input.id || '').trim();
  if (id) {
    const existing = meta.factions.find(f => f.id === id);
    need(existing, '找不到这个阵营');
    need(!meta.factions.some(f => f.id !== id && f.name.toLowerCase() === name.toLowerCase()), `已经有叫「${name}」的阵营了`);
    existing.name = name;
    if (input.color !== undefined) existing.color = cleanColor(input.color, existing.color);
    return existing;
  }
  need(meta.factions.length < MAX_FACTIONS, `最多创建 ${MAX_FACTIONS} 个阵营`);
  need(!meta.factions.some(f => f.name.toLowerCase() === name.toLowerCase()), `已经有叫「${name}」的阵营了`);
  const nextId = 'f_' + crypto.randomBytes(4).toString('hex');
  const color = cleanColor(input.color, FACTION_COLORS[meta.factions.length % FACTION_COLORS.length]);
  const faction = { id: nextId, name, color };
  meta.factions.push(faction);
  return faction;
}

function deleteFaction(meta, id) {
  const fid = String(id || '').trim();
  const idx = meta.factions.findIndex(f => f.id === fid);
  need(idx >= 0, '找不到这个阵营');
  const [removed] = meta.factions.splice(idx, 1);
  for (const [key, item] of Object.entries(meta.items)) {
    if (item.faction === fid) {
      item.faction = '';
      if (!item.role && !item.faction && !item.tags.length) delete meta.items[key];
    }
  }
  return removed;
}

function reorderFactions(meta, ids) {
  need(Array.isArray(ids), '顺序列表不对');
  const byId = new Map(meta.factions.map(f => [f.id, f]));
  const next = [];
  for (const raw of ids) {
    const id = String(raw || '');
    const f = byId.get(id);
    if (f) { next.push(f); byId.delete(id); }
  }
  for (const rest of byId.values()) next.push(rest);
  meta.factions = next;
  return next;
}

// 说话人建成数据库角色时，把 s:<名字> 的标签与阵营无缝迁移到 a<id>
function migrateSpeakerMeta(meta, name, actorId) {
  const fromKey = 's:' + String(name || '').trim();
  const toKey = 'a' + Number(actorId);
  if (!meta.items[fromKey] || meta.items[toKey]) return false;
  meta.items[toKey] = meta.items[fromKey];
  delete meta.items[fromKey];
  return true;
}

module.exports = {
  FACTION_COLORS,
  validPersonKey,
  normalizeMeta,
  readPeopleMeta,
  viewPeopleMeta,
  savePeopleMeta,
  setPersonMeta,
  batchSetPeopleMeta,
  upsertFaction,
  deleteFaction,
  reorderFactions,
  migrateSpeakerMeta,
};
