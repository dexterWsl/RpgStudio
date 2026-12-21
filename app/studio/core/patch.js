'use strict';
// 对照原版的增量补丁
//   导入时把 data JSON 全文和素材哈希记在 _baselines/<游戏>/
//   导出只记相对这份快照的增删改：地图事件、公共事件按 id，数据库、开关、变量按下标
//   zip 里同时放上改过的 data JSON 全文。解压覆盖到原版游戏就能直接玩；拖回编辑器仍按补丁清单合并
//   合进新版本时用快照、当前工程、新版本做三方合并，同一条两边都改过就留下来，不自动覆盖
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const { UserError } = require('../lib/util.js');
const { listZip, extractEntry } = require('./zip.js');
const mapEffects = require('./map-effects.js');
const variableRules = require('./variable-rules.js');
const quests = require('./quests.js');
const worldTime = require('./world-time.js');
const mapEnemies = require('./map-enemies.js');
const shop = require('./shop.js');
const directions = require('./directions.js');
const animated = require('./animated-portrait.js');
const layered = require('./layered-portrait.js');
const stage = require('./stage.js');
const pageConditions = require('./page-conditions.js');

const SCAN = ['data', 'www/data', 'img', 'www/img', 'audio', 'www/audio', 'movies', 'www/movies'];
const SKIP = /(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db|desktop\.ini)(\/|$)/i;
const INDEXED = new Set(['switches', 'variables']);
const LIMIT = 512 * 1048576;

const PLUGIN_RELS = [
  'js/plugins.js', stage.PLUGIN_FILE, mapEffects.PLUGIN_FILE, variableRules.PLUGIN_FILE,
  require('./games').PLUGIN_FILE, quests.PLUGIN_FILE, worldTime.PLUGIN_FILE, mapEnemies.PLUGIN_FILE, shop.PLUGIN_FILE,
  directions.PLUGIN_FILE, animated.PLUGIN_FILE, layered.PLUGIN_FILE, pageConditions.PLUGIN_FILE,
  require('./custom-menu.js').PLUGIN_FILE,
];

const abs = (root, rel) => path.join(root, ...String(rel || '').split('/'));
const sha1 = buf => crypto.createHash('sha1').update(buf).digest('hex');
const isDataJson = rel => /^(www\/)?data\/.+\.json$/i.test(rel);

function pluginRels() {
  const out = [];
  for (const rel of PLUGIN_RELS) { out.push(rel); out.push('www/' + rel); }
  return out;
}

function readGameId(gameDir) {
  for (const rel of ['data/System.json', 'www/data/System.json']) {
    const file = abs(gameDir, rel);
    if (!fs.existsSync(file)) continue;
    try {
      const sys = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
      const id = sys.advanced && sys.advanced.gameId;
      if (id == null || id === '') return '';
      return String(id);
    } catch { return ''; }
  }
  return '';
}

function baselineKey(gameDir) {
  const id = readGameId(gameDir).replace(/[^\w-]/g, '');
  if (id) return ('game-' + id).slice(0, 80);
  return 'dir-' + sha1(path.resolve(gameDir));
}

function canon(v) {
  if (Array.isArray(v)) {
    const a = [];
    for (let i = 0; i < v.length; i++) a.push(canon(v[i] == null ? null : v[i]));
    return a;
  }
  if (v && typeof v === 'object') {
    const o = {};
    for (const k of Object.keys(v).sort()) o[k] = canon(v[k]);
    return o;
  }
  return v;
}
function same(a, b) {
  if (a === b) return true;
  if (a == null || b == null) return a == null && b == null;
  return JSON.stringify(canon(a)) === JSON.stringify(canon(b));
}

function classify(json) {
  if (Array.isArray(json)) return 'array';
  if (json && typeof json === 'object' && Array.isArray(json.events) && typeof json.width === 'number') return 'map';
  if (json && typeof json === 'object') return 'object';
  return 'value';
}

function slotId(value, index) {
  return value && typeof value === 'object' && value.id != null ? value.id : index;
}

function diffSlots(baseArr, oursArr) {
  const b = baseArr || [], o = oursArr || [];
  const n = Math.max(b.length, o.length);
  const items = [];
  for (let i = 0; i < n; i++) {
    const bv = i < b.length ? (b[i] ?? null) : null;
    const ov = i < o.length ? (o[i] ?? null) : null;
    if (same(bv, ov)) continue;
    const id = ov != null ? slotId(ov, i) : slotId(bv, i);
    if (ov == null) items.push({ id, index: i, op: 'delete' });
    else items.push({ id, index: i, op: bv == null ? 'add' : 'replace', value: ov });
  }
  return items;
}

function diffMap(base, ours) {
  const fields = {}, removed = [];
  const keys = new Set([...Object.keys(base), ...Object.keys(ours)]);
  keys.delete('events');
  for (const k of keys) {
    if (same(base[k], ours[k])) continue;
    if (!(k in ours)) removed.push(k);
    else fields[k] = ours[k];
  }
  return {
    op: 'change', kind: 'map',
    events: diffSlots(base.events, ours.events),
    eventCount: (ours.events || []).length,
    fields, removed,
  };
}

function diffObject(base, ours) {
  const fields = {}, arrays = {}, removed = [];
  const keys = new Set([...Object.keys(base || {}), ...Object.keys(ours || {})]);
  for (const k of keys) {
    if (same(base[k], ours[k])) continue;
    if (!(k in ours)) { removed.push(k); continue; }
    if (INDEXED.has(k) && Array.isArray(base[k]) && Array.isArray(ours[k])) arrays[k] = { length: ours[k].length, items: diffSlots(base[k], ours[k]) };
    else fields[k] = ours[k];
  }
  return { op: 'change', kind: 'object', fields, arrays, removed };
}

function diffJsonText(baseText, oursText) {
  let base, ours;
  try {
    base = JSON.parse(String(baseText).replace(/^\uFEFF/, ''));
    ours = JSON.parse(String(oursText).replace(/^\uFEFF/, ''));
  } catch { return null; }
  if (same(base, ours)) return { unchanged: true };
  const kind = classify(base) === classify(ours) ? classify(ours) : 'json';
  if (kind === 'map') return diffMap(base, ours);
  if (kind === 'array') return { op: 'change', kind: 'array', length: ours.length, items: diffSlots(base, ours) };
  if (kind === 'object') return diffObject(base, ours);
  return { op: 'change', kind: 'json', value: ours };
}

function applySlots(baseArr, items, length) {
  const out = (baseArr || []).map(v => (v == null ? null : v));
  for (const item of items || []) {
    const i = item.index != null ? item.index : item.id;
    while (out.length <= i) out.push(null);
    out[i] = item.op === 'delete' ? null : item.value;
  }
  if (typeof length === 'number') {
    out.length = length;
    for (let i = 0; i < out.length; i++) if (out[i] === undefined) out[i] = null;
  }
  return out;
}

function applyJson(base, entry) {
  if (!entry || entry.op === 'delete') return undefined;
  if (entry.op === 'add' || entry.kind === 'json') return entry.value;
  if (entry.kind === 'array') return applySlots(Array.isArray(base) ? base : [], entry.items, entry.length);
  const out = JSON.parse(JSON.stringify(base == null ? {} : base));
  if (entry.kind === 'map') {
    out.events = applySlots(out.events, entry.events, entry.eventCount);
    for (const k of entry.removed || []) delete out[k];
    Object.assign(out, entry.fields || {});
    return out;
  }
  if (entry.kind === 'object') {
    for (const k of entry.removed || []) delete out[k];
    Object.assign(out, entry.fields || {});
    for (const [k, spec] of Object.entries(entry.arrays || {})) out[k] = applySlots(out[k], spec.items, spec.length);
    return out;
  }
  return entry.value;
}

function walk(root, rel, into) {
  let list = [];
  try { list = fs.readdirSync(abs(root, rel), { withFileTypes: true }); } catch { return; }
  for (const e of list) {
    const child = rel + '/' + e.name;
    if (SKIP.test(child)) continue;
    if (e.isDirectory()) walk(root, child, into);
    else into.push(child);
  }
}

function fileInfo(file) {
  const buf = fs.readFileSync(file);
  return { size: buf.length, hash: sha1(buf) };
}

function scan(root) {
  const files = {}, rels = [];
  for (const sub of SCAN) walk(root, sub, rels);
  for (const rel of pluginRels()) {
    const file = abs(root, rel);
    try { if (fs.statSync(file).isFile()) rels.push(rel); } catch { }
  }
  for (const rel of rels) {
    if (files[rel]) continue;
    try { files[rel] = fileInfo(abs(root, rel)); } catch { }
  }
  return files;
}

function captureBaseline(dest, gameDir) {
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });
  const files = scan(gameDir);
  for (const rel of Object.keys(files)) {
    if (!isDataJson(rel)) continue;
    const out = abs(dest, rel);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.copyFileSync(abs(gameDir, rel), out);
  }
  const manifest = {
    version: 1, gameId: readGameId(gameDir), gameDir: path.resolve(gameDir), capturedAt: Date.now(), files,
  };
  fs.writeFileSync(path.join(dest, 'manifest.json'), JSON.stringify(manifest), 'utf8');
  return manifest;
}

function ensureBaseline(dest, gameDir) {
  if (fs.existsSync(path.join(dest, 'manifest.json'))) return false;
  captureBaseline(dest, gameDir);
  return true;
}

function readManifest(dest) {
  const file = path.join(dest, 'manifest.json');
  if (!fs.existsSync(file)) throw new UserError('请先指定原版文件夹');
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function buildExport(baselineDir, gameDir) {
  const manifest = readManifest(baselineDir);
  const current = scan(gameDir);
  const names = new Set([...Object.keys(manifest.files || {}), ...Object.keys(current)]);
  const files = [], blobs = [], playable = [];
  for (const rel of [...names].sort()) {
    const base = manifest.files[rel];
    const cur = current[rel];
    if (base && cur && base.hash === cur.hash) continue;
    if (!cur) { files.push({ path: rel, op: 'delete' }); continue; }
    if (isDataJson(rel)) {
      if (!base) {
        try {
          files.push({ path: rel, op: 'add', kind: 'json', value: JSON.parse(fs.readFileSync(abs(gameDir, rel), 'utf8').replace(/^\uFEFF/, '')) });
          playable.push(rel);
        } catch { blobs.push(rel); files.push({ path: rel, op: 'add', kind: 'file', size: cur.size, hash: cur.hash }); }
        continue;
      }
      const baseFile = abs(baselineDir, rel);
      if (!fs.existsSync(baseFile)) throw new UserError('原版快照缺了 ' + rel);
      const diff = diffJsonText(fs.readFileSync(baseFile, 'utf8'), fs.readFileSync(abs(gameDir, rel), 'utf8'));
      if (!diff) { blobs.push(rel); files.push({ path: rel, op: 'change', kind: 'file', size: cur.size, hash: cur.hash }); continue; }
      if (diff.unchanged) continue;
      files.push({ path: rel, ...diff });
      // 游戏只认 data 里的 JSON。解压覆盖时用这份全文，不读 patch.json
      playable.push(rel);
      continue;
    }
    blobs.push(rel);
    files.push({ path: rel, op: base ? 'change' : 'add', kind: 'file', size: cur.size, hash: cur.hash });
  }
  if (!files.length) throw new UserError('相对原版没有改动');
  const patch = Buffer.from(JSON.stringify({ version: 1, files }));
  const entries = [{ name: 'patch.json', data: patch }];
  for (const rel of blobs) entries.push({ name: rel, data: fs.readFileSync(abs(gameDir, rel)) });
  for (const rel of playable) entries.push({ name: rel, data: fs.readFileSync(abs(gameDir, rel)) });
  const bytes = entries.reduce((n, e) => n + e.data.length, 0);
  if (bytes >= LIMIT) throw new UserError('补丁太大（超过 512MB），直接复制工程文件夹吧：' + gameDir);
  return { patch: { version: 1, files }, entries };
}

function rmStringify(obj) {
  const S = v => JSON.stringify(v);
  if (Array.isArray(obj)) return '[\n' + obj.map(S).join(',\n') + '\n]';
  if (obj && typeof obj === 'object') {
    return '{\n' + Object.entries(obj).map(([k, v]) => S(k) + ':' + (k === 'events' && Array.isArray(v) ? '[\n' + v.map(S).join(',\n') + '\n]' : S(v))).join(',\n') + '\n}';
  }
  return S(obj);
}

function writeJsonLike(dest, data, styleFrom) {
  let text = JSON.stringify(data);
  if (styleFrom && fs.existsSync(styleFrom)) {
    try {
      const raw = fs.readFileSync(styleFrom, 'utf8').replace(/^\uFEFF/, '');
      if (rmStringify(JSON.parse(raw)) === raw) text = rmStringify(data);
    } catch { }
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, text, 'utf8');
}

function mergeSlots(base, ours, upstream) {
  const b = base || [], o = ours || [], u = upstream || [];
  const n = Math.max(b.length, o.length, u.length);
  const out = [], conflicts = [];
  for (let i = 0; i < n; i++) {
    const bv = i < b.length ? (b[i] ?? null) : null;
    const ov = i < o.length ? (o[i] ?? null) : null;
    const uv = i < u.length ? (u[i] ?? null) : null;
    if (same(ov, bv)) { out[i] = uv; continue; }
    if (same(uv, bv) || same(ov, uv)) { out[i] = ov; continue; }
    out[i] = uv;
    const labeled = [ov, uv, bv].find(v => v && typeof v === 'object' && v.id != null);
    conflicts.push({ id: labeled ? labeled.id : i, kind: 'entry' });
  }
  return { value: out, conflicts };
}

function assignField(out, key, value) {
  if (value === undefined) delete out[key];
  else out[key] = value;
}

function mergeMap(base, ours, upstream) {
  const out = JSON.parse(JSON.stringify(upstream));
  const ev = mergeSlots(base.events, ours.events, upstream.events);
  out.events = ev.value;
  const conflicts = ev.conflicts.map(c => ({ id: c.id, kind: 'event' }));
  const keys = new Set([...Object.keys(base), ...Object.keys(ours), ...Object.keys(upstream)]);
  keys.delete('events');
  for (const k of keys) {
    if (same(ours[k], base[k])) continue;
    if (same(upstream[k], base[k]) || same(ours[k], upstream[k])) { assignField(out, k, ours[k]); continue; }
    conflicts.push({ id: k, kind: 'field' });
  }
  return { value: out, conflicts };
}

function mergeObject(base, ours, upstream) {
  const out = JSON.parse(JSON.stringify(upstream || {}));
  const conflicts = [];
  const keys = new Set([...Object.keys(base || {}), ...Object.keys(ours || {}), ...Object.keys(upstream || {})]);
  for (const k of keys) {
    const b = base ? base[k] : undefined, o = ours ? ours[k] : undefined, u = upstream ? upstream[k] : undefined;
    if (INDEXED.has(k) && [b, o, u].every(v => v == null || Array.isArray(v))) {
      const merged = mergeSlots(b, o, u);
      out[k] = merged.value;
      for (const c of merged.conflicts) conflicts.push({ id: c.id, kind: 'entry' });
      continue;
    }
    if (same(o, b)) continue;
    if (same(u, b) || same(o, u)) { assignField(out, k, o); continue; }
    conflicts.push({ id: k, kind: 'field' });
  }
  return { value: out, conflicts };
}

function mergeJson(base, ours, upstream) {
  const kind = classify(base);
  if (kind !== classify(ours) || kind !== classify(upstream)) return { value: upstream, conflicts: [{ id: '', kind: 'file' }] };
  if (kind === 'map') return mergeMap(base, ours, upstream);
  if (kind === 'array') {
    const merged = mergeSlots(base, ours, upstream);
    return { value: merged.value, conflicts: merged.conflicts };
  }
  if (kind === 'object') return mergeObject(base, ours, upstream);
  if (same(ours, base)) return { value: upstream, conflicts: [] };
  if (same(upstream, base) || same(ours, upstream)) return { value: ours, conflicts: [] };
  return { value: upstream, conflicts: [{ id: '', kind: 'file' }] };
}

function readJsonFile(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
}

function fileAction(baseHash, oursHash, upHash) {
  if (oursHash === upHash || oursHash === baseHash) return 'keep';
  if (upHash === baseHash) return oursHash ? 'ours' : 'delete';
  return 'conflict';
}

function prepareOut(out, upstream, ours) {
  const dest = path.resolve(out), up = path.resolve(upstream), mine = path.resolve(ours);
  if (!fs.existsSync(up) || !fs.statSync(up).isDirectory()) throw new UserError('找不到新版本文件夹：' + up);
  const game = ['data/System.json', 'www/data/System.json'].some(rel => fs.existsSync(abs(up, rel)));
  if (!game) throw new UserError('新版本文件夹里没有 RPG Maker 游戏（找不到 data/System.json）');
  const inside = (dir, other) => dir === other || dir.startsWith(other + path.sep);
  if (inside(dest, up) || inside(up, dest)) throw new UserError('结果文件夹不能放在新版本里面，也不能盖住新版本');
  if (inside(dest, mine) || inside(mine, dest)) throw new UserError('结果文件夹不能是当前工程');
  if (fs.existsSync(dest)) {
    if (fs.readdirSync(dest).length) throw new UserError('结果文件夹里已经有文件：' + dest);
  } else fs.mkdirSync(dest, { recursive: true });
  return dest;
}

function copyRel(fromRoot, toRoot, rel) {
  const to = abs(toRoot, rel);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(abs(fromRoot, rel), to);
}

function merge({ baselineDir, oursDir, upstreamDir, outDir }) {
  const manifest = readManifest(baselineDir);
  const dest = prepareOut(outDir, upstreamDir, oursDir);
  const up = path.resolve(upstreamDir), mine = path.resolve(oursDir);
  fs.cpSync(up, dest, { recursive: true, filter: src => !SKIP.test(src.replace(/\\/g, '/')) });
  const baseFiles = manifest.files || {};
  const oursFiles = scan(mine);
  const upFiles = scan(up);
  const names = new Set([...Object.keys(baseFiles), ...Object.keys(oursFiles), ...Object.keys(upFiles)]);
  const conflicts = [], applied = [];
  for (const rel of [...names].sort()) {
    const base = baseFiles[rel], ours = oursFiles[rel], upstream = upFiles[rel];
    const action = fileAction(base && base.hash, ours && ours.hash, upstream && upstream.hash);
    const structural = action === 'conflict' && isDataJson(rel) && base && ours && upstream;
    if (structural) {
      let docs;
      try { docs = [abs(baselineDir, rel), abs(mine, rel), abs(up, rel)].map(readJsonFile); }
      catch { conflicts.push({ path: rel, id: '', kind: 'file' }); continue; }
      const merged = mergeJson(docs[0], docs[1], docs[2]);
      writeJsonLike(abs(dest, rel), merged.value, abs(up, rel));
      applied.push(rel);
      for (const c of merged.conflicts) conflicts.push({ path: rel, id: c.id, kind: c.kind });
      continue;
    }
    if (action === 'conflict') { conflicts.push({ path: rel, id: '', kind: 'file' }); continue; }
    if (action === 'delete') {
      fs.rmSync(abs(dest, rel), { force: true });
      applied.push(rel);
      continue;
    }
    if (action === 'ours') {
      copyRel(mine, dest, rel);
      applied.push(rel);
    }
  }
  return { out: dest, conflicts, applied };
}

const normRel = name => String(name || '').replace(/\\/g, '/').replace(/^\.\//, '');
const overlayRel = rel => /^(data|www\/data|img|www\/img|audio|www\/audio|movies|www\/movies)\//i.test(rel)
  || /^(www\/)?js\/plugins\.js$/i.test(rel) || /^(www\/)?js\/plugins\/[^/]+$/i.test(rel);

function safeDest(gameDir, rel) {
  const root = path.resolve(gameDir);
  const dest = path.resolve(root, ...normRel(rel).split('/').filter(Boolean));
  if (dest !== root && !dest.startsWith(root + path.sep)) throw new UserError('改动包里的路径不对：' + rel);
  if (dest === root) throw new UserError('改动包里的路径不对：' + rel);
  return dest;
}

function classifyArchive(zipFile) {
  const names = listZip(zipFile).filter(e => !e.dir).map(e => normRel(e.name));
  if (names.includes('patch.json')) return 'patch';
  const engine = names.some(n => /(^|\/)(js\/rmmz_core\.js|js\/rpg_core\.js|www\/js\/rpg_core\.js|game\.rmmzproject|Game\.rpgproject)$/i.test(n));
  const system = names.some(n => /(^|\/)(www\/)?data\/System\.json$/i.test(n));
  if (engine && system) return 'game';
  if (names.some(overlayRel)) return 'overlay';
  return 'game';
}

async function readZipJson(zipFile, entry) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-patch-read-'));
  const tmp = path.join(dir, 'patch.json');
  try {
    await extractEntry(zipFile, entry, tmp);
    return JSON.parse(fs.readFileSync(tmp, 'utf8').replace(/^\uFEFF/, ''));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

async function applyArchive(baselineDir, gameDir, zipFile, options = {}) {
  const entries = listZip(zipFile).filter(e => !e.dir && !SKIP.test(normRel(e.name)));
  const byName = new Map(entries.map(e => [normRel(e.name), e]));
  const stage = fs.mkdtempSync(path.join(gameDir, '.rpgstudio-patch-'));
  const operations = [], destinations = new Set();
  function plan(rel, remove) {
    const dest = safeDest(gameDir, rel);
    const key = process.platform === 'win32' ? dest.toLowerCase() : dest;
    if (!overlayRel(rel) || destinations.has(key)) throw new UserError('改动包里的文件路径不合法或重复：' + rel);
    destinations.add(key);
    const staged = safeDest(stage, rel);
    fs.mkdirSync(path.dirname(staged), { recursive: true });
    const original = fs.existsSync(dest) ? fileInfo(dest).hash : null;
    operations.push({ rel, dest, staged, original, remove });
    return operations[operations.length - 1];
  }
  try {
    if (byName.has('patch.json')) {
      const patch = await readZipJson(zipFile, byName.get('patch.json'));
      if (patch.version !== 1 || !Array.isArray(patch.files)) throw new UserError('改动包的清单格式不对');
      for (const file of patch.files) {
        if (!file || !['add', 'change', 'delete'].includes(file.op)) throw new UserError('改动包的清单格式不对');
        const rel = normRel(file.path);
        const operation = plan(rel, file.op === 'delete');
        if (operation.remove) continue;
        if (file.kind === 'file') {
          const blob = byName.get(rel);
          if (!blob) throw new UserError('改动包缺了 ' + rel);
          await extractEntry(zipFile, blob, operation.staged);
          continue;
        }
        const baseFile = abs(baselineDir, rel);
        // 增量只覆盖清单里的条目，当前工程中其他已改过的条目继续保留。
        const base = file.op === 'add' ? null : (operation.original ? readJsonFile(operation.dest) : (fs.existsSync(baseFile) ? readJsonFile(baseFile) : null));
        const next = applyJson(base, file);
        if (next === undefined) throw new UserError('改动包的文件格式不对：' + rel);
        writeJsonLike(operation.staged, next, operation.original ? operation.dest : baseFile);
      }
    } else {
      for (const [rel, entry] of byName) {
        if (!overlayRel(rel)) continue;
        await extractEntry(zipFile, entry, plan(rel, false).staged);
      }
    }
    if (!operations.length) throw new UserError('这个压缩包里没有能铺到游戏上的改动');
    // 解压和校验全部完成后，先确认暂存期间没有其他编辑，再备份并同步替换。
    for (const op of operations) {
      const current = fs.existsSync(op.dest) ? fileInfo(op.dest).hash : null;
      if (current !== op.original) throw new UserError('导入期间文件已在别处修改，请重试：' + op.rel);
    }
    const backupRoot = options.backupsDir || path.join(gameDir, 'backups', 'studio');
    fs.mkdirSync(backupRoot, { recursive: true });
    const backup = fs.mkdtempSync(path.join(backupRoot, 'patch-'));
    for (const op of operations) if (op.original) copyRel(gameDir, backup, op.rel);
    const done = [];
    try {
      for (const op of operations) {
        fs.mkdirSync(path.dirname(op.dest), { recursive: true });
        if (op.remove) fs.rmSync(op.dest, { force: true });
        else fs.renameSync(op.staged, op.dest);
        done.push(op);
      }
    } catch (error) {
      for (const op of done.reverse()) {
        if (op.original) copyRel(backup, gameDir, op.rel);
        else fs.rmSync(op.dest, { force: true });
      }
      throw error;
    }
    return operations.map(op => op.rel);
  } finally { fs.rmSync(stage, { recursive: true, force: true }); }
}

module.exports = {
  baselineKey, captureBaseline, ensureBaseline, readManifest, buildExport, applyJson, merge, same, classifyArchive, applyArchive,
};
