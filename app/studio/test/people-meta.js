'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { createStudio } = require('../handler.js');
const { blankData } = require('../core/blank.js');
const { blankPage, END } = require('../lib/util.js');

function testFrontendClassify() {
  const ctx = vm.createContext({
    window: {},
    matchMedia: () => ({ matches: true }),
    setInterval: () => 0,
    document: {},
    esc: s => String(s == null ? '' : s),
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../web/js/people.js'), 'utf8'), ctx);

  const people = [
    { key: 'a1', actorId: 1, name: '林默', nickname: '主角', speakerOnly: false, lines: 20, pages: 5 },
    { key: 'a2', actorId: 2, name: '彼岸花', nickname: '学生会长', speakerOnly: false, lines: 15, pages: 4 },
    { key: 'a3', actorId: 3, name: '萤草', nickname: '保健委员', speakerOnly: false, lines: 8, pages: 3 },
    { key: 'a4', actorId: 4, name: '山兔', nickname: '探险队', speakerOnly: false, lines: 6, pages: 2 },
    { key: 'a5', actorId: 5, name: '路人甲', nickname: '', speakerOnly: false, lines: 2, pages: 1 },
    { key: 's:门卫', actorId: 0, name: '门卫', nickname: '', speakerOnly: true, lines: 3, pages: 1 },
    { key: 's:广播', actorId: 0, name: '广播', nickname: '', speakerOnly: true, lines: 1, pages: 1 },
  ];
  const meta = {
    factions: [
      { id: 'f1', name: '阵营1·学生会', color: '#5aa9e6' },
      { id: 'f2', name: '阵营2·社团联盟', color: '#f2c14e' },
    ],
    items: {
      a2: { role: 'main', faction: 'f1', tags: ['会长', '学霸'] },
      a1: { role: 'main', faction: 'f2', tags: ['主角'] },
      a3: { role: 'npc', faction: 'f1', tags: ['治愈'] },
      a4: { role: '', faction: 'f2', tags: [] }, // 只设了阵营未标星，自动归入该阵营 NPC
      's:门卫': { role: 'npc', faction: '', tags: ['保安'] },
    },
  };

  const arr = a => [...a];
  const all = ctx.classifyPeople(people, meta, {});
  // 主要人物置顶并按阵营顺序排：a2（f1）在 a1（f2）前，且携带阵营对象以渲染在小人下方
  assert.deepEqual(arr(all.mainList.map(p => p.key)), ['a2', 'a1']);
  assert.equal(all.mainList[0].factionObj.name, '阵营1·学生会');
  assert.equal(all.mainList[1].factionObj.name, '阵营2·社团联盟');
  // 下方 NPC 按阵营 1、阵营 2 分组展示
  assert.deepEqual(arr(all.npcGroups.map(g => g.faction.name)), ['阵营1·学生会', '阵营2·社团联盟']);
  assert.deepEqual(arr(all.npcGroups[0].people.map(p => p.key)), ['a3']);
  assert.deepEqual(arr(all.npcGroups[1].people.map(p => p.key)), ['a4']);
  // 未分阵营 NPC
  assert.deepEqual(arr(all.unassignedNpcs.map(p => p.key)), ['s:门卫']);
  // 其余未分类人物与说话人
  assert.deepEqual(arr(all.plainActors.map(p => p.key)), ['a5']);
  assert.deepEqual(arr(all.plainSpeakers.map(p => p.key)), ['s:广播']);

  // 按阵营筛选 f1：同时可以看到该阵营的主要人物（a2）和 NPC（a3）
  const onlyF1 = ctx.classifyPeople(people, meta, { faction: 'f1' });
  assert.deepEqual(arr(onlyF1.mainList.map(p => p.key)), ['a2']);
  assert.equal(onlyF1.npcGroups.length, 1);
  assert.deepEqual(arr(onlyF1.npcGroups[0].people.map(p => p.key)), ['a3']);

  // 按自定义标签筛选
  const byTag = ctx.classifyPeople(people, meta, { tag: '治愈' });
  assert.equal(byTag.mainList.length, 0);
  assert.equal(byTag.npcGroups.length, 1);
  assert.deepEqual(arr(byTag.npcGroups[0].people.map(p => p.key)), ['a3']);

  // 按关键字搜阵营名
  const byQuery = ctx.classifyPeople(people, meta, { q: '社团联盟' });
  assert.deepEqual(arr(byQuery.mainList.map(p => p.key)), ['a1']);
  assert.deepEqual(arr(byQuery.npcGroups[0].people.map(p => p.key)), ['a4']);
  console.log('前端人物分组（主要人物置顶、阵营标签、NPC 分阵营、组合筛选）：通过');
}

async function testBackendApi() {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-people-meta-'));
  const game = path.join(temp, 'game'), data = path.join(game, 'data');
  const backupsDir = path.join(temp, 'backups');
  fs.mkdirSync(data, { recursive: true });

  const files = blankData({ title: '人物标签测试', fonts: {} });
  files['Actors.json'][1].name = '主角';
  files['Actors.json'].push(
    { ...files['Actors.json'][1], id: 2, name: '学生会长' },
    { ...files['Actors.json'][1], id: 3, name: '委员A' },
    { ...files['Actors.json'][1], id: 4, name: '店员B' }
  );
  const page = blankPage();
  page.list = [
    { code: 101, indent: 0, parameters: ['', 0, 0, 2, '神秘商人'] },
    { code: 401, indent: 0, parameters: ['欢迎光临'] },
    END(),
  ];
  files['Map001.json'].events[1] = { id: 1, name: '商店', x: 3, y: 3, pages: [page] };
  for (const [name, doc] of Object.entries(files)) fs.writeFileSync(path.join(data, name), JSON.stringify(doc), 'utf8');
  fs.writeFileSync(path.join(game, 'rpgstudio.json'), JSON.stringify({ createdBy: 'rpgStudio', settings: {} }, null, 2), 'utf8');

  const studio = createStudio({ gameDir: game, backupsDir });
  const server = http.createServer((req, res) => studio.handle(req, res));
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}/api/studio/`;
    const { projectKey } = await (await fetch(base + 'project')).json();
    const post = (route, body) => fetch(base + route, {
      method: 'POST',
      headers: { 'x-studio-project': projectKey, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }).then(async r => ({ status: r.status, body: await r.json() }));

    // 1. 创建阵营 1、阵营 2
    const f1 = await post('people/faction/save', { name: '阵营1', color: '#5aa9e6' });
    assert.equal(f1.status, 200);
    const f2 = await post('people/faction/save', { name: '阵营2', color: '#f2c14e' });
    assert.equal(f2.status, 200);
    // 重名校验
    const dup = await post('people/faction/save', { name: '阵营1', color: '#e48fb6' });
    assert.equal(dup.status, 400);

    // 2. 设置主要人物（黄色五角星收藏）及其阵营和标签
    const m1 = await post('person/meta', { key: 'a1', role: 'main', faction: f1.body.faction.id, tags: ['核心', '可操作', '核心'] });
    assert.equal(m1.status, 200);
    assert.deepEqual(m1.body.item.tags, ['核心', '可操作']);

    // 3. 批量把 NPC 加入阵营 2（含数据库角色和台词说话人）
    const batch = await post('people/meta/batch', { keys: ['a3', 'a4', 's:神秘商人'], role: 'npc', faction: f2.body.faction.id });
    assert.equal(batch.status, 200);
    assert.equal(batch.body.updated, 3);

    // 4. 调整阵营顺序（阵营2 移到 阵营1 前）
    const reordered = await post('people/faction/reorder', { ids: [f2.body.faction.id, f1.body.faction.id] });
    assert.equal(reordered.status, 200);
    assert.deepEqual(reordered.body.meta.factions.map(f => f.name), ['阵营2', '阵营1']);

    // 5. GET people 和 GET person 返回完整元数据
    const list = await (await fetch(base + 'people')).json();
    assert.equal(list.meta.factions.length, 2);
    assert.equal(list.meta.items.a1.role, 'main');
    assert.equal(list.meta.items.a1.faction, f1.body.faction.id);
    const p1 = await (await fetch(base + 'person?key=a1')).json();
    assert.equal(p1.personMeta.role, 'main');
    assert.equal(p1.personMeta.faction, f1.body.faction.id);

    // 6. 说话人「神秘商人」建成数据库角色后，自动迁移其 NPC 与阵营标签
    const created = await post('actor/create', { name: '神秘商人' });
    assert.equal(created.status, 200);
    const afterMigrate = await (await fetch(base + 'people')).json();
    const migratedKey = 'a' + created.body.id;
    assert.equal(afterMigrate.meta.items['s:神秘商人'], undefined);
    assert.equal(afterMigrate.meta.items[migratedKey].role, 'npc');
    assert.equal(afterMigrate.meta.items[migratedKey].faction, f2.body.faction.id);

    // 7. 删除阵营 2：自动清空对应人物的 faction，但保留 NPC 定位
    const del = await post('people/faction/delete', { id: f2.body.faction.id });
    assert.equal(del.status, 200);
    assert.equal(del.body.meta.factions.length, 1);
    assert.equal(del.body.meta.items.a3.role, 'npc');
    assert.equal(del.body.meta.items.a3.faction, '');

    // 8. 验证持久化写入 rpgstudio.json
    const savedFile = JSON.parse(fs.readFileSync(path.join(game, 'rpgstudio.json'), 'utf8'));
    assert.equal(savedFile.settings.peopleMeta.items.a1.role, 'main');
    assert.equal(savedFile.settings.peopleMeta.factions[0].name, '阵营1');

    console.log('后端人物标签、主要人物收藏、阵营增删改排序、批量归类与持久化：通过');
  } finally {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

async function main() {
  testFrontendClassify();
  await testBackendApi();
}

main().catch(error => { console.error(error); process.exitCode = 1; });
