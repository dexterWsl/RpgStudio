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
const { canvas, encodePng } = require('../lib/png.js');
const stage = require('../core/stage.js');

function testSpriteFramesRuntime() {
  // 在模拟 RPG Maker 引擎对象中直接验证 RpgStudio_SpriteFrames 运行时行为（多帧 vs 默认 3 帧共存）
  class Game_CharacterBase {
    constructor(name, index = 0) {
      this._characterName = name;
      this._characterIndex = index;
      this._pattern = 1;
      this._walkAnime = true;
      this._stepAnime = false;
    }
    characterName() { return this._characterName; }
    characterIndex() { return this._characterIndex; }
    hasWalkAnime() { return this._walkAnime; }
    hasStepAnime() { return this._stepAnime; }
    originalPattern() { return 1; }
    maxPattern() { return 4; }
    pattern() { return this._pattern < 3 ? this._pattern : 1; }
    resetPattern() { this._pattern = this.originalPattern(); }
    straighten() { if (this._walkAnime || this._stepAnime) this._pattern = 1; }
    animationWait() { return 9; }
    setImage(name, index) { this._characterName = name; this._characterIndex = index; }
  }
  class Sprite_Character {
    constructor(character, width, isBig) {
      this._character = character;
      this._characterName = character.characterName();
      this._tileId = 0;
      this._isBigCharacter = isBig;
      this.bitmap = { width, height: 256 };
    }
    patternWidth() { return this.bitmap.width / (this._isBigCharacter ? 3 : 12); }
    characterBlockX() { return this._isBigCharacter ? 0 : (this._character.characterIndex() % 4) * 3; }
    characterPatternX() { return this._character.pattern(); }
  }
  const sandbox = vm.createContext({
    Game_CharacterBase,
    Sprite_Character,
    $dataSystem: {
      rpgStudioSpriteFrames: {
        '$hero_8f': { frames: 8, idle: 0, loop: 'cycle', speed: 1 },
        '$hero_6f_pp': { frames: 6, idle: 2, loop: 'pingpong', speed: 1.5 },
      },
    },
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../web/sprite-frames-runtime.js'), 'utf8'), sandbox);

  // 1. 普通 3 帧老图：完全保持原生行为
  const oldChar = new Game_CharacterBase('$old', 0);
  const oldSpr = new Sprite_Character(oldChar, 144, true);
  assert.equal(oldChar.originalPattern(), 1);
  assert.equal(oldChar.maxPattern(), 4);
  assert.equal(oldChar.animationWait(), 9);
  assert.equal(oldSpr.patternWidth(), 48);

  // 2. 8 帧顺播图（512px 宽，每帧 64px）
  const runChar = new Game_CharacterBase('$hero_8f', 0);
  const runSpr = new Sprite_Character(runChar, 512, true);
  assert.equal(runChar.originalPattern(), 0);
  assert.equal(runChar.maxPattern(), 8);
  assert.equal(runSpr.patternWidth(), 64);
  assert(runChar.animationWait() < 9, '8 帧图应自动加快切帧间隔');
  const seq = [];
  for (let i = 0; i < 10; i++) {
    runChar._pattern = i % runChar.maxPattern();
    seq.push(runSpr.characterPatternX());
  }
  assert.deepEqual(seq, [0, 1, 2, 3, 4, 5, 6, 7, 0, 1]);
  runChar._pattern = 5;
  runChar.straighten();
  assert.equal(runChar._pattern, 0, 'straighten 应回到配置的站立帧 0');

  // 3. 6 帧往返图
  const ppChar = new Game_CharacterBase('$hero_6f_pp', 0);
  const ppSpr = new Sprite_Character(ppChar, 384, true);
  assert.equal(ppChar.maxPattern(), 10);
  const ppSeq = [];
  for (let i = 0; i < 10; i++) {
    ppChar._pattern = i;
    ppSeq.push(ppSpr.characterPatternX());
  }
  assert.deepEqual(ppSeq, [0, 1, 2, 3, 4, 5, 4, 3, 2, 1]);
  // 切换图像后应自动重置帧索引
  ppChar._pattern = 8;
  ppChar.setImage('$old', 0);
  assert.equal(ppChar._pattern, 1);

  console.log('RpgStudio_SpriteFrames 多帧运行时逻辑（顺播、往返、站立帧、兼容性）：通过');
}

function testStageLookRuntime() {
  // 在模拟 RPG Maker 环境中验证 RpgStudio_Stage 的 look（#换装）运行时刷新主角与地图 NPC
  const registered = {};
  const actors = [
    null,
    { id: 1, name: '林默', characterName: '$protagonist', characterIndex: 0, faceName: 'face_protagonist', faceIndex: 0 },
    { id: 2, name: '测试角色', characterName: '$testlook', characterIndex: 0, faceName: 'face_testlook', faceIndex: 0 },
  ];
  class Game_Actor {
    constructor(d) {
      this._id = d.id;
      this._name = d.name;
      this._characterName = d.characterName;
      this._characterIndex = d.characterIndex;
      this._faceName = d.faceName;
      this._faceIndex = d.faceIndex;
    }
    actorId() { return this._id; }
    name() { return this._name; }
    setCharacterImage(n, i) { this._characterName = n; this._characterIndex = i; }
    setFaceImage(n, i) { this._faceName = n; this._faceIndex = i; }
  }
  const actorObjs = [null, new Game_Actor(actors[1]), new Game_Actor(actors[2])];
  class Game_Event {
    constructor(name, sheet, index) {
      this._ev = { name };
      this._page = { image: { characterName: sheet, characterIndex: index } };
      this._characterName = sheet;
      this._characterIndex = index;
    }
    event() { return this._ev; }
    page() { return this._page; }
    setImage(n, i) { this._characterName = n; this._characterIndex = i; }
    setupPageSettings() { this.setImage(this._page.image.characterName, this._page.image.characterIndex); }
  }
  const npcTest = new Game_Event('测试角色·教室', '$testlook', 0);
  const npcOther = new Game_Event('路人甲', '$other', 0);
  let refreshed = 0;

  const sandbox = vm.createContext({
    window: {},
    Sprite: class {},
    Bitmap: class {},
    Scene_Map: class { start() {} },
    Scene_Base: class {},
    Game_Character: class {},
    Game_CharacterBase: class {},
    PluginManager: { registerCommand: (plugin, cmd, fn) => { registered[cmd] = fn; } },
    DataManager: { setupNewGame() {} },
    Game_Player: class { refresh() { refreshed++; } performTransfer() {} },
    Game_Event,
    Game_Interpreter: class { pluginCommand() {} updateWaitMode() { return false; } },
    Game_Message: class { clear() {} },
    Window_ChoiceList: class { makeCommandList() {} drawItem() {} },
    AudioManager: { stopAll() {}, stopBgm() {}, playBgm() {} },
    Graphics: {},
    SceneManager: {},
    Spriteset_Base: class { createPictures() {} },
    Spriteset_Map: class { createUpperLayer() {} update() {} createBalloon() {} removeBalloon() {} },
    Window_Message: class { startMessage() {} terminateMessage() {} },
    Game_Map: class { refresh() {} },
    $plugins: [],
    $dataActors: actors,
    $dataSystem: {
      rpgStudioActorLooks: {
        '2': [{ name: '礼服', characterName: '$testlook_dress', characterIndex: 0, faceName: 'face_dress', faceIndex: 1 }],
      },
    },
    $gameActors: { _data: actorObjs, actor: id => actorObjs[id] },
    $gameParty: { leader: () => actorObjs[1], inBattle: () => false },
    $gamePlayer: { refresh() { refreshed++; } },
    $gameMap: { events: () => [npcTest, npcOther] },
    $gameTemp: {},
  });
  vm.runInContext(stage.pluginSource(), sandbox);

  assert(typeof registered.look === 'function', 'RpgStudio_Stage 应注册 look 指令');
  // 执行换装：测试角色 → 礼服
  registered.look.call({}, { actor: '2', look: '礼服', sheet: '$testlook_dress', index: '0', face: 'face_dress', faceIndex: '1' });
  assert.equal(actorObjs[2]._characterName, '$testlook_dress');
  assert.equal(actorObjs[2]._faceName, 'face_dress');
  assert.equal(actorObjs[2]._faceIndex, 1);
  assert.equal(npcTest._characterName, '$testlook_dress', '当前地图上的对应 NPC 应立即换装');
  assert.equal(npcOther._characterName, '$other', '无关 NPC 不受影响');
  assert(refreshed > 0);

  // 模拟切图后新事件页刷新：setupPageSettings 应自动保持已换装的礼服
  const npcNextMap = new Game_Event('测试角色', '$testlook', 0);
  npcNextMap.setupPageSettings();
  assert.equal(npcNextMap._characterName, '$testlook_dress', '切图后对应 NPC 仍保持当前造型');

  // 换回默认
  registered.look.call({}, { actor: '2', look: '默认', sheet: '$testlook', index: '0', face: 'face_testlook', faceIndex: '0' });
  assert.equal(actorObjs[2]._characterName, '$testlook');
  assert.equal(actorObjs[2]._faceName, 'face_testlook');
  assert.equal(npcTest._characterName, '$testlook', '换回默认后地图 NPC 也恢复原貌');

  console.log('RpgStudio_Stage #换装 运行时联动（主角/角色数据 + 地图 NPC + 跨图保持 + 恢复默认）：通过');
}

async function testEndToEndApiAndScript() {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-looks-frames-'));
  const game = path.join(temp, 'game'), data = path.join(game, 'data');
  const chars = path.join(game, 'img', 'characters');
  const faces = path.join(game, 'img', 'faces');
  const jsDir = path.join(game, 'js');
  const backupsDir = path.join(temp, 'backups');
  fs.mkdirSync(data, { recursive: true });
  fs.mkdirSync(chars, { recursive: true });
  fs.mkdirSync(faces, { recursive: true });
  fs.mkdirSync(path.join(jsDir, 'plugins'), { recursive: true });

  const files = blankData({ title: '多帧与换装测试', fonts: {} });
  Object.assign(files['Actors.json'][1], { name: '林默', characterName: '$hero', characterIndex: 0, faceName: 'face_hero', faceIndex: 0 });
  files['Actors.json'].push({ ...files['Actors.json'][1], id: 2, name: '测试角色', characterName: '$flower', characterIndex: 0, faceName: 'face_hero', faceIndex: 1 });
  const page = blankPage();
  page.list = [END()];
  files['Map001.json'].events[1] = { id: 1, name: '测试事件', x: 2, y: 2, pages: [page] };
  for (const [name, doc] of Object.entries(files)) fs.writeFileSync(path.join(data, name), JSON.stringify(doc), 'utf8');
  fs.writeFileSync(path.join(jsDir, 'plugins.js'), 'var $plugins =\n[\n];\n', 'utf8');
  fs.writeFileSync(path.join(game, 'rpgstudio.json'), JSON.stringify({ createdBy: 'rpgStudio', settings: {} }), 'utf8');

  // 准备普通 3 帧图和头像图
  fs.writeFileSync(path.join(chars, '$hero.png'), encodePng(canvas(144, 192)));
  fs.writeFileSync(path.join(chars, '$flower.png'), encodePng(canvas(144, 192)));
  fs.writeFileSync(path.join(faces, 'face_hero.png'), encodePng(canvas(576, 288)));

  const studio = createStudio({ gameDir: game, backupsDir });
  const server = http.createServer((req, res) => studio.handle(req, res));
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}/api/studio/`;
    const proj0 = await (await fetch(base + 'project')).json();
    const pkey = proj0.projectKey;
    const post = (route, body) => fetch(base + route, {
      method: 'POST',
      headers: { 'x-studio-project': pkey, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }).then(async r => ({ status: r.status, body: await r.json() }));

    // 1. 保存一张 8 帧单人行走图（8 列 × 4 行 = 384 × 256）
    const png8 = encodePng(canvas(384, 256)).toString('base64');
    const up = await post('image/save', {
      sub: 'characters',
      name: '$flower_run8',
      data: 'data:image/png;base64,' + png8,
      frames: 8,
      idle: 0,
      loop: 'cycle',
      speed: 1.2,
    });
    assert.equal(up.status, 200);
    assert.equal(up.body.spriteFrames['$flower_run8'].frames, 8);
    assert.equal(up.body.spriteFrames['$flower_run8'].speed, 1.2);
    assert(fs.existsSync(path.join(jsDir, 'plugins', 'RpgStudio_SpriteFrames.js')), '应自动安装多帧运行时插件');

    // 验证 GET project 与 GET sheets 返回 spriteFrames
    const proj1 = await (await fetch(base + 'project')).json();
    assert.equal(proj1.spriteFrames['$flower_run8'].frames, 8);
    const sheets = await (await fetch(base + 'sheets?sub=characters')).json();
    assert.equal(sheets.frames['$flower_run8'].frames, 8);

    // 2. 通过 sprite/frames 调整该图的站立帧与速度
    const adj = await post('sprite/frames', { name: '$flower_run8', frames: 8, idle: 1, loop: 'cycle', speed: 1.5 });
    assert.equal(adj.status, 200);
    assert.equal(adj.body.spec.idle, 1);
    assert.equal(adj.body.spec.speed, 1.5);

    // 3. 给角色 2（测试角色）关联多个小人造型（含多帧小人）
    const look1 = await post('actor/look/save', {
      actorId: 2,
      name: '疾跑8帧',
      characterName: '$flower_run8',
      characterIndex: 0,
      faceName: 'face_hero',
      faceIndex: 2,
    });
    assert.equal(look1.status, 200);
    assert.equal(look1.body.looks.length, 1);
    const look2 = await post('actor/look/save', {
      actorId: 2,
      name: '便服',
      characterName: '$hero',
      characterIndex: 0,
    });
    assert.equal(look2.status, 200);
    assert.equal(look2.body.looks.length, 2);

    // 验证小人库删除保护：被造型关联的 $flower_run8 不能直接删
    const delBlocked = await post('assets/delete', { kind: 'img', sub: 'characters', name: '$flower_run8' });
    assert.equal(delBlocked.status, 400);
    assert.match(delBlocked.body.error, /引用/);

    // 4. 在事件中写 #换装 语法保存并验证无损 roundtrip
    const scriptText = '测试角色：准备换装！\n#换装 测试角色 疾跑8帧\n#换装 测试角色 默认';
    const at = { type: 'map', map: 1, ev: 1, page: 0 };
    const savedEv = await post('text', { at, text: scriptText });
    assert.equal(savedEv.status, 200, JSON.stringify(savedEv.body));
    const evView = await (await fetch(base + 'event?map=1&ev=1')).json();
    assert.equal(evView.pages[0].script.text.trim(), scriptText);
    assert(fs.existsSync(path.join(jsDir, 'plugins', 'RpgStudio_Stage.js')), '使用 #换装 后应自动安装 RpgStudio_Stage.js');

    // 验证不存在的造型名会给出清晰报错
    const badLook = await post('text', { at, text: '#换装 测试角色 不存在造型' });
    assert.equal(badLook.status, 400);
    assert.match(badLook.body.error, /还没有叫「不存在造型」的关联小人/);

    // 5. 移除「便服」造型并验证 GET actor/looks
    const delLook = await post('actor/look/delete', { actorId: 2, name: '便服' });
    assert.equal(delLook.status, 200);
    assert.equal(delLook.body.looks.length, 1);
    const allLooks = await (await fetch(base + 'actor/looks')).json();
    assert.equal(allLooks.actors.find(a => a.id === 2).looks.length, 1);

    // 6. 整图立绘：直接上传 PNG + 从图库选用 + #立绘 保存/简写 + 引用保护与备份删除
    const bustPng = encodePng(canvas(360, 520)).toString('base64');
    const upPort1 = await post('person/portrait/save', { key: 'a2', label: '默认', data: 'data:image/png;base64,' + bustPng });
    assert.equal(upPort1.status, 200);
    assert.equal(upPort1.body.picture, '立绘/测试角色_默认');
    assert.equal(upPort1.body.width, 360);
    assert.equal(upPort1.body.height, 520);

    // 从工程图库（pictures）选用已有图片
    fs.mkdirSync(path.join(game, 'img', 'pictures'), { recursive: true });
    fs.writeFileSync(path.join(game, 'img', 'pictures', 'sample_smile.png'), encodePng(canvas(320, 480)));
    const upPort2 = await post('person/portrait/save', { key: 'a2', label: '微笑', sourcePicture: 'sample_smile' });
    assert.equal(upPort2.status, 200);
    assert.equal(upPort2.body.portraits.length, 2);

    const p2View = await (await fetch(base + 'person?key=a2')).json();
    assert.deepEqual(p2View.portraits.map(x => x.label), ['默认', '微笑']);
    const allPorts = await (await fetch(base + 'actor/portraits')).json();
    assert.equal(allPorts.people.find(x => x.key === 'a2').portraits.length, 2);

    // 在剧情里使用 #立绘 测试角色 默认 左 与 #立绘 测试角色 微笑 及 #退场 测试角色
    const portScript = '#立绘 测试角色 默认 左\n测试角色：你好。\n#立绘 测试角色 微笑\n#退场 测试角色';
    const savePortEv = await post('text', { at, text: portScript });
    assert.equal(savePortEv.status, 200, JSON.stringify(savePortEv.body));
    const evPortView = await (await fetch(base + 'event?map=1&ev=1')).json();
    assert.equal(evPortView.pages[0].script.text.trim(), portScript);

    // 简写 #立绘 测试角色（未建分层立绘时自动匹配 整图立绘/测试角色_默认）
    const saveShort = await post('text', { at, text: '#立绘 测试角色\n测试角色：简写测试\n#退场 测试角色' });
    assert.equal(saveShort.status, 200, JSON.stringify(saveShort.body));

    // 引用保护：正在被剧情引用的「默认」立绘不能直接删除
    const delPortBlocked = await post('person/portrait/delete', { key: 'a2', label: '默认' });
    assert.equal(delPortBlocked.status, 400);
    assert.match(delPortBlocked.body.error, /引用/);

    // 未被引用的「微笑」立绘可安全备份删除
    const delPortOk = await post('person/portrait/delete', { key: 'a2', label: '微笑' });
    assert.equal(delPortOk.status, 200);
    assert.equal(delPortOk.body.portraits.length, 1);
    assert(fs.existsSync(delPortOk.body.backup), '删除立绘前应自动备份');

    console.log('端到端 API（多帧上传/调整 + 人物多小人关联 + 整图立绘直传/选用 + #换装/#立绘无损往返）：通过');
  } finally {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

async function main() {
  testSpriteFramesRuntime();
  testStageLookRuntime();
  await testEndToEndApiAndScript();
}

main().catch(error => { console.error(error); process.exitCode = 1; });
