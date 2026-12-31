'use strict';
// node app/studio/test/map-effects.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { createStudio } = require('../handler.js');
const { blankData } = require('../core/blank.js');
const { listZip, extractEntry } = require('../core/zip.js');
const Effects = require('../core/map-effects.js');
const Maps = require('../core/maps.js');

async function test() {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-map-effects-'));
  const game = path.join(temp, 'game');
  const note = '给地图的备注\r\n<OtherPlugin:true>\n';
  const files = blankData({ title: '地图效果回归测试', fonts: {} });
  files['Map001.json'].note = note;
  files['Map001.json'].data[5 * 17 * 13] = 63;
  const tileset = files['Tilesets.json'][1];
  tileset.tilesetNames[1] = '测试地形';
  tileset.tilesetNames[5] = '测试图块';
  tileset.flags[2] = 0x80;
  tileset.flags[3] = 0x100;
  tileset.flags[2816 + 7] = 0x200;
  fs.mkdirSync(path.join(game, 'data'), { recursive: true });
  fs.mkdirSync(path.join(game, 'js'), { recursive: true });
  for (const [name, data] of Object.entries(files)) fs.writeFileSync(path.join(game, 'data', name), JSON.stringify(data), 'utf8');
  const plugins = path.join(game, 'js/plugins.js');
  fs.writeFileSync(plugins, 'var $plugins = [\n];\n', 'utf8');
  const studio = createStudio({ projects: { dir: path.join(temp, 'projects') } });
  const project = studio.registry.add({ gameDir: game, mode: 'copy', addedAt: Date.now() - 1000 });
  const server = http.createServer((req, res) => studio.handle(req, res));
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}/api/studio/`;
    let key;
    async function api(route, body, status = 200) {
      const headers = key ? { 'x-studio-project': key } : {};
      const response = await fetch(base + route, body === undefined ? { headers } : {
        method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body),
      });
      const data = await response.json();
      assert.equal(response.status, status, data.error);
      return data;
    }
    key = (await api('project')).projectKey;
    const rules = await api('map/tile-rules?map=1&ids=2,3,2823');
    const edit = { map: 1, ids: [2, 3, 2823], tileset: rules.tileset, hash: rules.hash, mask: 15, bits: 15, rule: { blockLight: true } };
    const updatedTiles = await api('map/tile-rules', edit);
    assert.equal(updatedTiles.flags[2], 0x8f);
    assert.equal(updatedTiles.flags[3], 0x10f);
    assert.equal(updatedTiles.flags[2816 + 7], 0x20f);
    assert(updatedTiles.flags.slice(2816, 2816 + 48).every(flag => (flag & 15) === 15));
    await api('map/tile-rules', edit, 400);
    assert.deepEqual(updatedTiles.rules[2816], { blockLight: true });
    const wallMap = { width: 4, height: 2, data: new Array(4 * 2 * 6).fill(0) };
    wallMap.data[4 * 2 * 2 + 1] = 2823;
    const blockedBy = Effects.makeLightBlockers(wallMap, updatedTiles.rules, 0);
    assert(Effects.lightReachesTile(blockedBy, .5, .5, 1, 0));
    assert(!Effects.lightReachesTile(blockedBy, .5, .5, 2, 0));
    assert.equal(Effects.makeLightBlockers(wallMap, updatedTiles.rules, 1 << 2), null);

    const old = await api('maptiles?id=1');
    assert.deepEqual(old.terrain, []);
    assert.deepEqual(old.passage, []);
    assert.deepEqual(old.lights, []);
    assert.equal(old.hash, Maps.hashData([old.width, old.height, old.data, old.terrain]));
    assert.equal((await api('map?id=1')).props.note, note);
    assert.equal(old.walkLayer, 0);
    assert(!Object.hasOwn(studio.project.map(1), 'rpgStudioWalkLayer'));
    await api('map/walk-layer', { map: 1, walkLayer: 5 }, 400);
    assert.equal((await api('map/walk-layer', { map: 1, previous: 0, walkLayer: 3 })).walkLayer, 3);
    assert.equal((await api('map?id=1')).walkLayer, 3);
    assert.equal((await api('maptiles?id=1')).hash, old.hash);
    await api('map/walk-layer', { map: 1, previous: 0, walkLayer: 2 }, 400);

    // 相同的一叠图块，原生把不可通行的树冠当作阻挡，自定行走层只看下面的地面。
    const stack = { width: 2, height: 1, data: [0, 0, 0, 0, 1, 2, 2, 1] };
    const flags = [0x10, 0x00, 0x0f];
    assert(!Maps.passable(stack, flags, 0, 0));
    assert(Maps.passable(stack, flags, 1, 0));
    stack.rpgStudioWalkLayer = 3;
    assert(Maps.passable(stack, flags, 0, 0));
    assert(!Maps.passable(stack, flags, 1, 0));
    assert.equal(Effects.walkTileFlag(stack, flags, 0, 0, [2]), 0x0f);

    const terrain = new Array(old.width * old.height).fill(0);
    terrain[0] = Effects.cell(0, 6);
    terrain[1] = Effects.cell(1, 0);
    terrain[old.width + 1] = Effects.cell(2, 0);
    assert(Effects.edgePassable(terrain[0], terrain[1], 6));
    assert(Effects.edgePassable(terrain[1], terrain[0], 4));
    assert(!Effects.edgePassable(terrain[0], terrain[1], 2));
    assert(!Effects.edgePassable(terrain[1], terrain[old.width + 1], 2));
    const save = { map: 1, data: old.data, terrain, hash: old.hash };
    const terrainSaved = await api('map/tiles', save);
    await api('map/tiles', save, 400);
    await api('map/tiles', { ...save, hash: terrainSaved.hash, terrain: [0] }, 400);
    await api('map/tiles', { ...save, hash: terrainSaved.hash, terrain: [45, ...terrain.slice(1)] }, 400);

    const { OPEN, BLOCKED } = Effects.PASSAGE;
    const passage = new Array(old.width * old.height).fill(0);
    passage[0] = OPEN;
    passage[old.width + 1] = BLOCKED;
    passage[old.width + 4] = OPEN;
    const draft = { map: 1, data: old.data, passage, hash: terrainSaved.hash };
    await api('map/tiles', { ...draft, passage: [OPEN] }, 400);
    await api('map/tiles', { ...draft, passage: [3, ...passage.slice(1)] }, 400);
    const { hash } = await api('map/tiles', draft);
    assert.notEqual(hash, terrainSaved.hash);
    await api('map/tiles', { ...save, hash: terrainSaved.hash }, 400);
    const saved = await api('maptiles?id=1');
    assert.deepEqual(saved.data, old.data);
    assert.deepEqual(saved.terrain, terrain);
    assert.deepEqual(saved.passage, passage);
    assert(Maps.passable(studio.project.map(1), [0x10], 0, 0));
    assert(!Maps.passable(studio.project.map(1), [0], 1, 1));
    assert(Maps.passable(studio.project.map(1), [0], 2, 0));

    const previous = Effects.readWeather(note), weather = { type: 'rain', power: 6, frames: 90 };
    await api('map/weather', { map: 1, previous, weather });
    await api('map/weather', { map: 1, previous, weather: { ...weather, type: 'snow' } }, 400);
    assert.equal((await api('maptiles?id=1')).hash, hash);
    assert.equal((await api('map?id=1')).props.note, note);
    assert.deepEqual((await api('map?id=1')).weather, weather);
    assert.equal((await api('map?id=1')).lightMode, 'circle');
    const flashlight = { map: 1, previous: weather, weather, previousRadius: 0, lightRadius: 6, previousLightMode: 'circle', lightMode: 'flashlight' };
    await api('map/weather', { ...flashlight, lightMode: 'invalid' }, 400);
    await api('map/weather', flashlight);
    assert.equal((await api('map?id=1')).lightMode, 'flashlight');
    await api('map/weather', { ...flashlight, lightRadius: 6, lightMode: 'circle' }, 400);
    const lit = await api('maptiles?id=1');
    assert.deepEqual(lit.lights, [{ target: 'player', mode: 'flashlight', radius: 6, brightness: 100, enabled: true }]);
    const wallLight = Effects.normalizeLight({ target: 'tile', x: 1, y: 1, mode: 'circle', radius: 3, direction: 6, brightness: 50, layer: 2 });
    const lights = [{ ...lit.lights[0], radius: 19.5, angle: 110 }, wallLight];
    const lightingSave = { map: 1, hash: lit.hash, data: lit.data, lights };
    await api('map/tiles', { ...lightingSave, lights: [...lights, wallLight] }, 400);
    await api('map/tiles', { ...lightingSave, lights: [wallLight, { ...wallLight, x: 2, brightness: 101 }] }, 400);
    await api('map/tiles', { ...lightingSave, lights: [{ ...lights[0], angle: 361 }] }, 400);
    await api('map/tiles', { ...lightingSave, lights: [{ ...lights[0], radius: 2.3 }] }, 400);
    await api('map/tiles', lightingSave);
    assert.deepEqual((await api('maptiles?id=1')).lights, lights);
    assert.equal(studio.project.map(1).rpgStudioLightRadius, undefined);
    assert.equal(fs.readFileSync(plugins, 'utf8').split(Effects.PLUGIN).length, 2);
    assert(fs.existsSync(path.join(game, Effects.PLUGIN_FILE)));

    await api('map/update', { map: 1, width: 3, height: 2, note: '更新备注' });
    const resized = await api('maptiles?id=1');
    assert.deepEqual(resized.terrain, [terrain[0], terrain[1], 0, 0, terrain[old.width + 1], 0]);
    assert.deepEqual(resized.passage, [OPEN, 0, 0, 0, BLOCKED, 0]);
    assert.equal(resized.data[5 * 3 * 2], 63);
    const copy = await api('map/create', { name: '地图副本', copyFrom: 1 });
    const copied = await api('maptiles?id=' + copy.id);
    assert.deepEqual(copied.terrain, resized.terrain);
    assert.deepEqual(copied.passage, resized.passage);
    assert.deepEqual((await api('map?id=' + copy.id)).weather, weather);
    assert.deepEqual(copied.lights, lights);
    assert.equal(copied.walkLayer, 3);
    assert.equal((await api('map?id=' + copy.id)).props.note, '更新备注');
    await api('map/walk-layer', { map: 1, previous: 3, walkLayer: 0 });
    assert(!Object.hasOwn(studio.project.map(1), 'rpgStudioWalkLayer'));

    const clearedTerrain = await api('map/tiles', { map: 1, hash: resized.hash, data: resized.data, terrain: new Array(6).fill(0) });
    assert.deepEqual((await api('maptiles?id=1')).passage, resized.passage);
    await api('map/tiles', { map: 1, hash: clearedTerrain.hash, data: resized.data, passage: new Array(6).fill(0) });
    assert.deepEqual((await api('maptiles?id=1')).passage, []);
    await api('map/weather', { map: 1, previous: weather, weather: Effects.readWeather('') });
    assert.equal(studio.project.map(1).note, '更新备注');

    const zip = await fetch(base + 'projects/export?id=' + project.id);
    assert.equal(zip.status, 200);
    const zipFile = path.join(temp, 'export.zip');
    fs.writeFileSync(zipFile, Buffer.from(await zip.arrayBuffer()));
    const exported = listZip(zipFile);
    const names = exported.map(file => file.name);
    assert(names.includes('patch.json'));
    assert(names.includes('js/plugins.js'), 'js/plugins.js');
    assert(names.includes(Effects.PLUGIN_FILE), Effects.PLUGIN_FILE);
    const patchFile = path.join(temp, 'patch.json');
    await extractEntry(zipFile, exported.find(file => file.name === 'patch.json'), patchFile);
    const patch = JSON.parse(fs.readFileSync(patchFile, 'utf8'));
    for (const file of ['data/Map001.json', 'data/Map002.json', 'data/Tilesets.json']) assert(patch.files.some(entry => entry.path === file), file);
    const copyFile = path.join(temp, 'Map002.json');
    await extractEntry(zipFile, exported.find(file => file.name === 'data/Map002.json'), copyFile);
    const exportedMap = JSON.parse(fs.readFileSync(copyFile, 'utf8'));
    assert.deepEqual(Effects.readPassage(exportedMap.note, exportedMap.width, exportedMap.height), resized.passage);
    assert.deepEqual(Effects.readLights(exportedMap), lights);
    assert.equal(Effects.readWalkLayer(exportedMap), 3);
    const tilesFile = path.join(temp, 'Tilesets.json');
    await extractEntry(zipFile, exported.find(file => file.name === 'data/Tilesets.json'), tilesFile);
    const exportedTiles = JSON.parse(fs.readFileSync(tilesFile, 'utf8'))[1];
    assert.equal(exportedTiles.flags[2], 0x8f);
    assert.deepEqual(exportedTiles.rpgStudioTileRules[2816], { blockLight: true });

    // 验证室外→室内日夜机制（role: indoor/emergency、定时断电、#光源 室内 开/关 双向写法）
    const roomLights = [
      Effects.normalizeLight({ target: 'tile', x: 1, y: 1, mode: 'window', radius: 4, direction: 6, brightness: 90, enabled: true, layer: 0, interact: false }),
      Effects.normalizeLight({ target: 'tile', x: 1, y: 0, mode: 'circle', radius: 5, direction: 2, brightness: 92, enabled: false, layer: 0, interact: false, role: 'indoor', color: '#ffe4ad' }),
      Effects.normalizeLight({ target: 'player', mode: 'circle', radius: 3.5, brightness: 85, enabled: true, role: 'emergency' }),
    ];
    assert.equal(roomLights[1].role, 'indoor');
    assert.equal(roomLights[2].role, 'emergency');
    assert.equal(Effects.computeLightingStatus('indoor', roomLights, 720, 1, 1).source, 'outdoor');
    assert.equal(Effects.computeLightingStatus('indoor', roomLights, 1185, 1, 1).source, 'moonlight');
    assert.equal(Effects.computeLightingStatus('indoor', roomLights, 1350, 1, 1).source, 'moonlight');
    const roomOnLights = roomLights.map(l => l.role === 'indoor' ? { ...l, enabled: true } : l);
    assert.equal(Effects.computeLightingStatus('indoor', roomOnLights, 1185, 1, 1).source, 'indoor');
    assert.equal(Effects.computeLightingStatus('indoor', roomOnLights, 1350, 1, 1).source, 'indoor');
    const power = { blackout: true, from: 1351, to: 320 };
    assert.equal(Effects.computeLightingStatus('indoor', roomOnLights, 1350, 1, 1, power).source, 'indoor');
    assert.equal(Effects.computeLightingStatus('indoor', roomOnLights, 1351, 1, 1, power).source, 'flashlight');
    assert.equal(Effects.resolveRoomLightsOn(1, roomOnLights, 319, 2, power), false);
    assert.equal(Effects.resolveRoomLightsOn(1, roomOnLights, 320, 2, power), true);
    assert.equal(Effects.lightPhaseOf(1201, { night: 1202 }), 'dusk');
    assert.equal(Effects.lightPhaseOf(1202, { night: 1202 }), 'night');
    const { createScript } = require('../core/script.js');
    const scriptApi = createScript(studio.project);
    const roomItems = scriptApi.parseScript('#光源 室内 开\n#光源 室内 关', { mapId: 1 });
    const roomCmds = scriptApi.scriptCommands(roomItems);
    const roomOut = roomCmds.filter(c => c.code === 357).map(c => scriptApi.stagingLine(c)).join('\n');
    assert.equal(roomOut, '#光源 室内 开\n#光源 室内 关');

    console.log('地图通行、光源、室内日夜与定时切换、批量图块规则与挡光、天气、地图缩放和复制、插件导出均通过');
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

test().catch(error => { console.error(error); process.exitCode = 1; });
