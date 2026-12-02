'use strict';
// node app/studio/test/patch.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { createStudio } = require('../handler.js');
const { createRegistry } = require('../core/projects.js');
const Patch = require('../core/patch.js');
const { writeZip } = require('../core/zip.js');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rpgstudio-patch-'));
const map = (a, b, extra = 'old') => ({
  width: 2, height: 2, data: [1, 2, 3, 4],
  events: [null, { id: 1, name: a }, { id: 2, name: b }, null, { id: 12, name: extra }],
});

function writeGame(dir, gameId, doc) {
  fs.mkdirSync(path.join(dir, 'data'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'data/System.json'), JSON.stringify({ gameTitle: 't', versionId: 1, advanced: { gameId } }), 'utf8');
  fs.writeFileSync(path.join(dir, 'data/Map001.json'), JSON.stringify(doc), 'utf8');
}
function readMap(dir) {
  return JSON.parse(fs.readFileSync(path.join(dir, 'data/Map001.json'), 'utf8'));
}

function reimportKeepsBaseline() {
  const projects = path.join(root, 'projects');
  const clean = path.join(root, 'clean'), dirty = path.join(root, 'dirty');
  writeGame(clean, 99, map('a', 'b'));
  writeGame(dirty, 99, map('changed', 'b'));
  fs.mkdirSync(path.join(clean, 'img'), { recursive: true });
  fs.writeFileSync(path.join(clean, 'img/a.png'), 'original-picture');
  const reg = createRegistry({ dir: projects });
  const first = reg.add({ id: 'one', name: '第一次', gameDir: clean, mode: 'inplace' });
  const snap = path.join(projects, '_baselines', first.baselineKey);
  const baseline = fs.readFileSync(path.join(snap, 'data/Map001.json'), 'utf8');
  assert.equal(JSON.parse(baseline).events[1].name, 'a');
  assert(!fs.existsSync(path.join(snap, 'img/a.png')));
  const manifest = JSON.parse(fs.readFileSync(path.join(snap, 'manifest.json'), 'utf8'));
  assert.equal(manifest.files['img/a.png'].size, Buffer.byteLength('original-picture'));
  reg.remove('one', true);
  assert(fs.existsSync(path.join(snap, 'manifest.json')));
  const second = reg.add({ id: 'two', name: '再导入', gameDir: dirty, mode: 'inplace' });
  assert.equal(second.baselineKey, first.baselineKey);
  assert.equal(fs.readFileSync(path.join(snap, 'data/Map001.json'), 'utf8'), baseline);
  reg.setBaseline('two', clean);
  assert.equal(fs.readFileSync(path.join(snap, 'data/Map001.json'), 'utf8'), baseline);
  assert.throws(() => reg.setBaseline('two', writeOther(path.join(root, 'other'))), /同一个游戏/);
  const dirtyFirst = path.join(root, 'dirty-first'), cleanLater = path.join(root, 'clean-later');
  writeGame(dirtyFirst, 77, map('dirty', 'b'));
  writeGame(cleanLater, 77, map('clean', 'b'));
  const again = createRegistry({ dir: path.join(root, 'projects-2') });
  const dirtyProject = again.add({ id: 'd', name: '脏的', gameDir: dirtyFirst, mode: 'inplace' });
  const dirtySnap = path.join(root, 'projects-2', '_baselines', dirtyProject.baselineKey, 'data/Map001.json');
  assert.equal(JSON.parse(fs.readFileSync(dirtySnap, 'utf8')).events[1].name, 'dirty');
  again.setBaseline('d', cleanLater);
  assert.equal(JSON.parse(fs.readFileSync(dirtySnap, 'utf8')).events[1].name, 'clean');
}

function writeOther(dir) {
  writeGame(dir, 100, map('z', 'z'));
  return dir;
}

function structuralExport() {
  const base = path.join(root, 'export-base'), work = path.join(root, 'export-work'), snap = path.join(root, 'export-snap');
  writeGame(base, 7, map('a', 'b'));
  fs.mkdirSync(path.join(base, 'img'), { recursive: true });
  fs.writeFileSync(path.join(base, 'img/gone.png'), 'gone');
  fs.cpSync(base, work, { recursive: true });
  const doc = readMap(work);
  doc.events[4].name = 'only-12';
  fs.writeFileSync(path.join(work, 'data/Map001.json'), JSON.stringify(doc), 'utf8');
  fs.rmSync(path.join(work, 'img/gone.png'));
  Patch.captureBaseline(snap, base);
  const { patch, entries } = Patch.buildExport(snap, work);
  const mapEntry = patch.files.find(f => f.path === 'data/Map001.json');
  assert.equal(mapEntry.kind, 'map');
  assert.deepEqual(mapEntry.events.map(e => e.id), [12]);
  assert.equal(mapEntry.fields.data, undefined);
  assert(patch.files.some(f => f.path === 'img/gone.png' && f.op === 'delete'));
  assert(entries.some(e => e.name === 'patch.json'));
  const packed = entries.find(e => e.name === 'data/Map001.json');
  assert(packed, '解压覆盖要用整份地图');
  assert.equal(JSON.parse(packed.data.toString('utf8')).events[4].name, 'only-12');
  const applied = Patch.applyJson(readMap(base), mapEntry);
  assert.equal(applied.events[4].name, 'only-12');
  assert.equal(applied.events[1].name, 'a');
  assert.deepEqual(applied.data, [1, 2, 3, 4]);
}

function mergeEvents() {
  const base = path.join(root, 'merge-base'), ours = path.join(root, 'merge-ours'), up = path.join(root, 'merge-up');
  const clash = path.join(root, 'merge-clash'), out = path.join(root, 'merge-out'), clashOut = path.join(root, 'merge-clash-out');
  const snap = path.join(root, 'merge-snap');
  writeGame(base, 5, map('a', 'b'));
  writeGame(ours, 5, map('ours', 'b', 'ours-12'));
  writeGame(up, 5, map('a', 'up'));
  writeGame(clash, 5, map('up-1', 'b'));
  Patch.captureBaseline(snap, base);
  const merged = Patch.merge({ baselineDir: snap, oursDir: ours, upstreamDir: up, outDir: out });
  const doc = readMap(out);
  assert.equal(merged.conflicts.length, 0);
  assert.equal(doc.events[1].name, 'ours');
  assert.equal(doc.events[2].name, 'up');
  assert.equal(doc.events[4].name, 'ours-12');
  assert.deepEqual(doc.data, [1, 2, 3, 4]);
  const conflicted = Patch.merge({ baselineDir: snap, oursDir: ours, upstreamDir: clash, outDir: clashOut });
  const kept = readMap(clashOut);
  assert.equal(kept.events[1].name, 'up-1');
  assert.equal(kept.events[4].name, 'ours-12');
  assert(conflicted.conflicts.some(c => c.path === 'data/Map001.json' && c.id === 1 && c.kind === 'event'));
  assert(!conflicted.conflicts.some(c => c.id === 12));
}

async function applyExportedZip() {
  const projects = path.join(root, 'apply-projects');
  const game = path.join(root, 'apply-game'), edited = path.join(root, 'apply-edited');
  writeGame(game, 11, map('a', 'b'));
  fs.cpSync(game, edited, { recursive: true });
  const doc = readMap(edited);
  doc.events[4].name = 'from-patch';
  fs.writeFileSync(path.join(edited, 'data/Map001.json'), JSON.stringify(doc), 'utf8');
  fs.mkdirSync(path.join(edited, 'img'), { recursive: true });
  fs.writeFileSync(path.join(edited, 'img/new.png'), 'picture');
  const reg = createRegistry({ dir: projects });
  const project = reg.add({ id: 'apply', name: '原版', gameDir: game, mode: 'inplace' });
  const snap = path.join(projects, '_baselines', project.baselineKey);
  const baselineBefore = fs.readFileSync(path.join(snap, 'data/Map001.json'), 'utf8');
  const built = Patch.buildExport(snap, edited);
  const packedMap = built.entries.find(e => e.name === 'data/Map001.json');
  assert(packedMap, '解压覆盖要用整份地图');
  assert.equal(JSON.parse(packedMap.data.toString('utf8')).events[4].name, 'from-patch');
  const patchZip = path.join(root, 'changes.zip');
  fs.writeFileSync(patchZip, writeZip(built.entries));
  assert.equal(Patch.classifyArchive(patchZip), 'patch');
  const malformedZip = path.join(root, 'incomplete.zip');
  const badPatch = { version: 1, files: [
    { path: 'data/Map001.json', op: 'delete' },
    { path: 'img/missing.png', op: 'add', kind: 'file' },
  ] };
  fs.writeFileSync(malformedZip, writeZip([{ name: 'patch.json', data: JSON.stringify(badPatch) }]));
  const mapBefore = fs.readFileSync(path.join(game, 'data/Map001.json'), 'utf8');
  await assert.rejects(Patch.applyArchive(snap, game, malformedZip), /缺了/);
  assert.equal(fs.readFileSync(path.join(game, 'data/Map001.json'), 'utf8'), mapBefore);
  assert(!fs.readdirSync(game).some(name => name.startsWith('.rpgstudio-patch-')));
  const current = readMap(game);
  current.events[2].name = 'already-edited';
  fs.writeFileSync(path.join(game, 'data/Map001.json'), JSON.stringify(current), 'utf8');
  const rename = fs.renameSync;
  fs.renameSync = (from, to) => {
    if (to === path.join(game, 'img/new.png')) throw new Error('模拟第二个文件写入失败');
    return rename(from, to);
  };
  try { await assert.rejects(Patch.applyArchive(snap, game, patchZip), /模拟第二个文件/); }
  finally { fs.renameSync = rename; }
  assert.deepEqual(readMap(game), current);
  assert(!fs.existsSync(path.join(game, 'img/new.png')));
  await Patch.applyArchive(snap, game, patchZip);
  assert.equal(readMap(game).events[4].name, 'from-patch');
  assert.equal(readMap(game).events[1].name, 'a');
  assert.equal(readMap(game).events[2].name, 'already-edited');
  const backupRoot = path.join(game, 'backups/studio');
  const savedMap = path.join(backupRoot, fs.readdirSync(backupRoot)[0], 'data/Map001.json');
  assert.equal(JSON.parse(fs.readFileSync(savedMap, 'utf8')).events[4].name, 'old');
  assert.equal(fs.readFileSync(path.join(game, 'img/new.png'), 'utf8'), 'picture');
  assert.equal(fs.readFileSync(path.join(snap, 'data/Map001.json'), 'utf8'), baselineBefore);
  const overlayZip = path.join(root, 'overlay.zip');
  const over = readMap(game);
  over.events[1].name = 'from-overlay';
  fs.writeFileSync(overlayZip, writeZip([{ name: 'data/Map001.json', data: JSON.stringify(over) }]));
  assert.equal(Patch.classifyArchive(overlayZip), 'overlay');
  await Patch.applyArchive(snap, game, overlayZip);
  assert.equal(readMap(game).events[1].name, 'from-overlay');
  assert.equal(fs.readFileSync(path.join(snap, 'data/Map001.json'), 'utf8'), baselineBefore);
  const engineZip = path.join(root, 'engine.zip');
  fs.writeFileSync(engineZip, writeZip([
    { name: 'data/System.json', data: '{}' },
    { name: 'js/rmmz_core.js', data: '' },
  ]));
  assert.equal(Patch.classifyArchive(engineZip), 'game');
}

async function uploadAppliesOntoCurrent() {
  const dir = path.join(root, 'upload-projects'), game = path.join(root, 'upload-game');
  writeGame(game, 13, map('a', 'b'));
  const studio = createStudio({ projects: { dir } });
  const project = studio.registry.add({ id: 'up', name: '原版', gameDir: game, mode: 'inplace' });
  const snapFile = path.join(dir, '_baselines', project.baselineKey, 'data/Map001.json');
  const baselineBefore = fs.readFileSync(snapFile, 'utf8');
  const changed = readMap(game);
  changed.events[2].name = 'dragged';
  const zip = writeZip([{ name: 'data/Map001.json', data: JSON.stringify(changed) }]);
  const server = http.createServer((req, res) => studio.handle(req, res));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/studio/upload/game?name=changes.zip`, { method: 'POST', body: zip, headers: { 'content-type': 'application/octet-stream' } });
    const body = await res.json();
    assert.equal(res.status, 200, JSON.stringify(body));
    assert.equal(body.applied, 1);
    assert.equal(readMap(game).events[2].name, 'dragged');
    assert.equal(fs.readFileSync(snapFile, 'utf8'), baselineBefore);
    assert.equal(studio.registry.list().filter(p => !p.builtin).length, 1);
  } finally { server.close(); }
}

async function exportNeedsBaseline() {
  const dir = path.join(root, 'http-projects'), game = path.join(root, 'http-game');
  writeGame(game, 3, map('a', 'b'));
  const studio = createStudio({ projects: { dir } });
  const project = studio.registry.add({ id: 'http', name: '没有原版', gameDir: game, mode: 'inplace' });
  fs.rmSync(path.join(dir, '_baselines', project.baselineKey), { recursive: true, force: true });
  const server = http.createServer((req, res) => studio.handle(req, res));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/studio/projects/export?id=http`);
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.match(body.error, /原版/);
  } finally { server.close(); }
}

(async () => {
  reimportKeepsBaseline();
  structuralExport();
  mergeEvents();
  await applyExportedZip();
  await uploadAppliesOntoCurrent();
  await exportNeedsBaseline();
  console.log('再导入不丢快照、按事件导出、事件级合并和同一事件冲突通过');
})().catch(error => { console.error(error); process.exitCode = 1; });
