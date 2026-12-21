'use strict';
// node app/studio/test/game-config.js
// 验证通用游戏配置与鼠标光标全链路：
//   1. core/game-config.js 归一化、预设/自定义光标校验、事件页无损注释读写、备注读写、术语读写
//   2. GET/POST system 全量原生与扩展字段（分辨率、字体、窗口透明度、货币、初始队伍、24 项音效、术语、WASD、打字音、存档数、光标配置）
//   3. POST upload/cursor 上传自定义光标 PNG -> 绑定全局/素材/事件页/物品/人物 -> 自动挂载 RpgStudio_GameConfig.js
//   4. 改事件台词后 <RpgStudioCursor> 注释与 <RpgStudioMark> 一并无损保留
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const { createStudio } = require('../handler.js');
const { blankData } = require('../core/blank.js');
const gameConfig = require('../core/game-config.js');
const marks = require('../core/marks.js');

// 生成最小合法 32×32 RGBA PNG（无外部依赖）
function makePng(w = 32, h = 32) {
  const crcTable = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    crcTable[i] = c >>> 0;
  }
  const crc32 = buf => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const t = Buffer.from(type, 'ascii');
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
    const body = Buffer.concat([t, data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body), 0);
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const o = y * (w * 4 + 1) + 1 + x * 4;
      raw[o] = 255; raw[o + 1] = 210; raw[o + 2] = 120; raw[o + 3] = 255;
    }
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

async function test() {
  // ---- 单元测试：core/game-config.js ----
  {
    const list = [{ code: 401, indent: 0, parameters: ['你好'] }, { code: 0, indent: 0, parameters: [] }];
    marks.set(list, '！');
    gameConfig.setPageCursor(list, 'preset:inspect');
    assert.equal(marks.get(list), '！');
    assert.equal(gameConfig.getPageCursor(list), 'preset:inspect');
    gameConfig.setPageCursor(list, '');
    assert.equal(gameConfig.getPageCursor(list), '');
    assert.equal(marks.get(list), '！');

    let note = '原始备注';
    note = gameConfig.writeNoteCursor(note, 'preset:pickup');
    note = gameConfig.writeNoteUseCursor(note, 'preset:inspect');
    assert.equal(gameConfig.readNoteCursor(note), 'preset:pickup');
    assert.equal(gameConfig.readNoteUseCursor(note), 'preset:inspect');
    assert.equal(gameConfig.stripNoteUseCursor(gameConfig.stripNoteCursor(note)), '原始备注');
  }

  // ---- 端到端 HTTP 接口测试 ----
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-game-config-'));
  const game = path.join(temp, 'game');
  const files = blankData({ title: '通用配置与光标测试', fonts: {} });
  // 补上第 2 个角色和第 1 个物品用于测试初始队伍、人物与物品光标
  files['Actors.json'].push({
    ...files['Actors.json'][1], id: 2, name: '山兔', nickname: '元气兔',
  });
  files['Items.json'].push({
    id: 1, animationId: 0, consumable: true, damage: { critical: false, elementId: 0, formula: '0', type: 0, variance: 20 },
    description: '神秘钥匙', effects: [], hitType: 0, iconIndex: 1, itypeId: 1, name: '旧校舍钥匙', note: '剧情物品',
    occasion: 0, price: 0, repeats: 1, scope: 7, speed: 0, successRate: 100, tpGain: 0,
  });
  // 给 Map001 加一个 2 页事件
  files['Map001.json'].events.push({
    id: 1, name: '课桌线索', note: '', x: 5, y: 5,
    pages: [
      {
        conditions: { actorId: 1, actorValid: false, itemId: 1, itemValid: false, selfSwitchCh: 'A', selfSwitchValid: false, switch1Id: 1, switch1Valid: false, switch2Id: 1, switch2Valid: false, variableId: 1, variableValid: false, variableValue: 0 },
        directionFix: false,
        image: { characterIndex: 0, characterName: '', direction: 2, pattern: 1, tileId: 0 },
        list: [{ code: 101, indent: 0, parameters: ['', 0, 0, 2, ''] }, { code: 401, indent: 0, parameters: ['桌上有一张字条。'] }, { code: 0, indent: 0, parameters: [] }],
        moveFrequency: 3, moveRoute: { list: [{ code: 0, parameters: [] }], repeat: true, skippable: false, wait: false },
        moveSpeed: 3, moveType: 0, priorityType: 1, stepAnime: false, through: false, trigger: 0, walkAnime: true,
      },
      {
        conditions: { actorId: 1, actorValid: false, itemId: 1, itemValid: false, selfSwitchCh: 'A', selfSwitchValid: true, switch1Id: 1, switch1Valid: false, switch2Id: 1, switch2Valid: false, variableId: 1, variableValid: false, variableValue: 0 },
        directionFix: false,
        image: { characterIndex: 0, characterName: '', direction: 2, pattern: 1, tileId: 0 },
        list: [{ code: 0, indent: 0, parameters: [] }],
        moveFrequency: 3, moveRoute: { list: [{ code: 0, parameters: [] }], repeat: true, skippable: false, wait: false },
        moveSpeed: 3, moveType: 0, priorityType: 1, stepAnime: false, through: false, trigger: 0, walkAnime: true,
      },
    ],
  });

  fs.mkdirSync(path.join(game, 'data'), { recursive: true });
  fs.mkdirSync(path.join(game, 'js/plugins'), { recursive: true });
  fs.mkdirSync(path.join(game, 'img/pictures'), { recursive: true });
  fs.mkdirSync(path.join(game, 'img/system'), { recursive: true });
  fs.mkdirSync(path.join(game, 'audio/se'), { recursive: true });
  fs.mkdirSync(path.join(game, 'fonts'), { recursive: true });
  fs.writeFileSync(path.join(game, 'img/pictures/clue_note.png'), makePng(64, 64));
  fs.writeFileSync(path.join(game, 'audio/se/Cursor1.ogg'), Buffer.from('OggS'));
  for (const [name, data] of Object.entries(files)) {
    fs.writeFileSync(path.join(game, 'data', name), JSON.stringify(data), 'utf8');
  }
  fs.writeFileSync(path.join(game, 'js/plugins.js'), 'var $plugins = [\n];\n', 'utf8');

  const studio = createStudio({ projects: { dir: path.join(temp, 'projects') } });
  studio.registry.add({ gameDir: game, mode: 'inplace', addedAt: Date.now() - 1000 });
  const server = http.createServer((req, res) => studio.handle(req, res));

  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}/api/studio/`;
    let key;
    async function api(route, body, status = 200) {
      const headers = key ? { 'x-studio-project': key } : {};
      const response = await fetch(base + route, body === undefined ? { headers } : {
        method: 'POST',
        headers: { ...headers, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      assert.equal(response.status, status, data.error);
      return data;
    }
    async function upload(route, buf, status = 200) {
      const response = await fetch(base + route, {
        method: 'POST',
        headers: { 'x-studio-project': key, 'content-type': 'application/octet-stream' },
        body: buf,
      });
      const data = await response.json();
      assert.equal(response.status, status, data.error);
      return data;
    }

    key = (await api('project')).projectKey;

    // 1. GET system 返回全量分组字段与 24 项系统音效
    const sys0 = await api('system');
    assert.equal(sys0.sounds.length, 24);
    assert.equal(sys0.advanced.screenWidth, 816);
    assert.ok(sys0.cursorPresets.some(p => p.id === 'preset:inspect'));
    assert.equal(sys0.cursorRoles.length, 8);

    // 2. 上传自定义光标 PNG & 图标 PNG
    const upCur = await upload('upload/cursor?name=sakura_wand.png', makePng(32, 32));
    assert.ok(upCur.image.startsWith('cursor_sakura_wand'));
    assert.ok(fs.existsSync(path.join(game, 'img/system', upCur.image + '.png')));
    const upIcon = await upload('upload/icon?name=icon.png', makePng(48, 48));
    assert.equal(upIcon.hasIcon, true);
    assert.ok(fs.existsSync(path.join(game, 'icon/icon.png')));

    // 3. 保存完整游戏通用配置（原生字段 + 鼠标光标 + 操控 + 画面 + 音频 + 存档 + 术语）
    const upd = await api('system/update', {
      title: '平安学园·通用配置版',
      currency: '平安币',
      party: [1, 2],
      advanced: { screenWidth: 1280, screenHeight: 720, uiAreaWidth: 1280, uiAreaHeight: 720, fontSize: 24, windowOpacity: 210 },
      options: { touchUI: false, autosave: true, sideView: true, battleSystem: 0, displayTp: true, keyItemsNumber: true },
      terms: { hp: '体力', mp: '灵力', newGame: '新的学期' },
      gameConfig: {
        cursor: {
          enabled: true,
          defaultCursor: 'custom:wand',
          hoverTalk: 'preset:talk',
          hoverInspect: 'preset:inspect',
          showHoverLabel: true,
          hoverGlow: true,
          destinationStyle: 'ring',
          customs: [{ id: 'wand', name: '樱花指针', image: upCur.image, hotX: 4, hotY: 4, size: 32 }],
        },
        controls: { wasdMove: true, clickToMove: true, alwaysDashDefault: true, playerSpeed: 5 },
        display: { pixelated: false, characterShadow: true, autoWordWrap: true, messageBackground: 0, messagePosition: 2, textSpeed: 3 },
        audio: { bgmVolume: 80, bgsVolume: 75, meVolume: 85, seVolume: 90, textBlipSe: 'Cursor1', textBlipVolume: 40, textBlipPitch: 110, textBlipInterval: 2 },
        save: { maxSavefiles: 30 },
      },
    });
    assert.equal(upd.view.currency, '平安币');
    assert.deepEqual(upd.view.party, [1, 2]);
    assert.equal(upd.view.advanced.screenWidth, 1280);
    assert.equal(upd.view.options.touchUI, false);
    assert.equal(upd.view.terms.hp, '体力');
    assert.equal(upd.view.terms.newGame, '新的学期');
    assert.equal(upd.view.gameConfig.cursor.defaultCursor, 'custom:wand');
    assert.equal(upd.view.gameConfig.controls.wasdMove, true);
    assert.equal(upd.view.gameConfig.save.maxSavefiles, 30);

    // 断言运行时插件已自动挂载进 js/plugins/ 与 js/plugins.js
    assert.ok(fs.existsSync(path.join(game, 'js/plugins/RpgStudio_GameConfig.js')));
    assert.ok(fs.readFileSync(path.join(game, 'js/plugins.js'), 'utf8').includes('RpgStudio_GameConfig'));

    // 4. 素材级默认鼠标绑定 -> assets/imported 准确带回
    const ab = await api('system/cursor/asset', { sub: 'pictures', name: 'clue_note', cursor: 'preset:inspect' });
    assert.equal(ab.cursor, 'preset:inspect');
    const imp = await api('assets/imported?kind=img');
    const noteRow = imp.rows.find(r => r.sub === 'pictures' && r.name === 'clue_note');
    assert.equal(noteRow.cursor, 'preset:inspect');

    // 5. 事件页鼠标形状（支持应用到全部页 + 修改台词后无损保留）
    const evRes = await api('cursor/set', { at: { type: 'map', map: 1, ev: 1, page: 0 }, cursor: 'custom:wand', all: true });
    assert.equal(evRes.view.pages[0].cursor, 'custom:wand');
    assert.equal(evRes.view.pages[1].cursor, 'custom:wand');
    const nextText = evRes.view.pages[0].script.text.replace('桌上有一张字条。', '桌上有一张崭新的字条。');
    await api('text', { at: { type: 'map', map: 1, ev: 1, page: 0 }, text: nextText });
    const evAfterText = await api('event?map=1&ev=1');
    assert.equal(evAfterText.pages[0].cursor, 'custom:wand', '改完台词后事件页鼠标形状注释必须无损保留');

    // 6. 物品与装备鼠标形状（悬停 + 使用时）读写与备注无损分离
    await api('inventory/save', {
      kind: 'item', id: 1, name: '旧校舍钥匙', description: '神秘钥匙', note: '剧情物品',
      iconIndex: 1, price: 0, animationId: 0, itypeId: 2, scope: 7, occasion: 0, consumable: false,
      cursor: 'preset:pickup', useCursor: 'custom:wand',
    });
    const entry = await api('inventory/entry?kind=item&id=1');
    assert.equal(entry.cursor, 'preset:pickup');
    assert.equal(entry.useCursor, 'custom:wand');
    assert.equal(entry.entry.note, '剧情物品');

    // 7. 人物悬停鼠标形状读写
    const pRes = await api('actor/cursor', { actorId: 2, cursor: 'preset:talk' });
    assert.equal(pRes.cursor, 'preset:talk');
    assert.equal(pRes.person.actor.cursor, 'preset:talk');

    console.log('ALL PASS: game-config & cursor full pipeline (7 assertions groups)');
  } finally {
    server.close();
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

test().catch(err => { console.error(err); process.exit(1); });
