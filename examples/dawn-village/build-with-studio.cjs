'use strict';
/**
 * 100% 纯通过 rpgStudio 正式 HTTP 接口（/api/studio/...）在原生空白 RPG Maker MZ 工程底座上全量构建
 * 《晨曦村勇者启程录》（examples/dawn-village/data/*.json）。
 *
 * 约束遵守：
 *  - 零修改原生 RPG Maker MZ 引擎代码、零修改 rpgStudio 核心代码
 *  - 零手写 355 JS 事件脚本、零手工篡改事件 JSON
 *  - 不捆绑任何 RPG Maker RTP 原始素材、不混入海岬灯塔示例资源
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { createStudio } = require('../../app/studio/handler.js');
const { createGame } = require('../../app/studio/core/blank.js');
const Layered = require('../../app/studio/core/layered-portrait.js');
const { inspectSource, required } = require('./prepare.cjs');

const EXAMPLE_DIR = __dirname;

const OPTIONAL_RTP = [
  'Window', 'ButtonSet', 'IconSet', 'GameOver', 'Shadow1', 'Shadow2',
  'States', 'Weapons1', 'Weapons2', 'Weapons3',
].map(name => `img/system/${name}.png`);

function buildTilesetFlags() {
  const flags = new Array(8192).fill(0);
  flags[0] = 0x10;
  const setAutotileBlock = (base, val) => {
    for (let s = 0; s < 48; s++) flags[base + s] = val;
  };
  for (let id = 2048; id < 2816; id++) flags[id] = 0x0f; // A1 水面不可通行
  for (let k = 0; k < 32; k++) setAutotileBlock(2816 + k * 48, 0x00); // A2 地面可通行
  for (const k of [4, 5, 6, 12, 13, 14, 20, 21, 22, 29, 30]) {
    setAutotileBlock(2816 + k * 48, 0x0f); // A2 篱笆/灌木不可通行
  }
  for (let id = 5888; id < 8192; id++) flags[id] = 0x0f; // A4 屋顶/墙体/森林边界不可通行

  for (const id of [
    5, 6, 7, 13, 14, 15, 21, 23, 29, 30, 31, 37, 38, 39, 45, 47,
    24, 137, 138, 139, 140, 141, 142, 143, 146, 147, 148, 149, 150, 151,
    152, 153, 154, 155, 156, 157, 158, 159, 164, 165, 166, 167,
    168, 169, 170, 171, 172, 173, 174, 175,
    178, 179, 180, 181, 182, 183, 184, 185, 186, 187, 188, 189, 190, 191,
    211, 226, 227,
  ]) {
    flags[id] = 0x0f; // Outside_B 实体摆件阻挡
  }
  for (const id of [16, 176, 177]) flags[id] = 0x10; // 路灯顶与树冠 ☆ 遮挡

  for (let id = 256; id < 512; id++) flags[id] = 0x0f; // Outside_C 雕像/石碑阻挡
  for (const id of [256, 320, 321, 322, 323]) flags[id] = 0x10; // 雕像上截 ☆ 遮挡
  return flags;
}

const A2 = (k, shape = 0) => 2816 + k * 48 + shape;
const A4 = (k, shape = 0) => 5888 + k * 48 + shape;

function buildVillageMapData(w, h) {
  const data = new Array(w * h * 6).fill(0);
  const put = (z, x, y, id) => {
    if (x >= 0 && x < w && y >= 0 && y < h) data[(z * h + y) * w + x] = id;
  };
  const rect = (z, x0, y0, x1, y1, id) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(z, x, y, id);
  };

  rect(0, 0, 0, w - 1, h - 1, A2(0, 0));
  for (let x = 0; x < w; x++) {
    if (x !== 10) {
      put(0, x, 0, A4(33, 0));
      put(0, x, 1, A4(41, 0));
    }
    put(0, x, h - 1, A4(33, 0));
  }
  for (let y = 0; y < h; y++) {
    put(0, 0, y, A4(33, 0));
    put(0, w - 1, y, A4(33, 0));
  }

  rect(0, 7, 6, 13, 11, A2(3, 0));
  rect(0, 9, 0, 11, 5, A2(1, 0));
  rect(0, 10, 0, 10, 6, A2(2, 0));
  rect(0, 3, 5, 7, 5, A2(1, 0));
  rect(0, 3, 10, 7, 11, A2(1, 0));
  rect(0, 13, 5, 16, 6, A2(1, 0));

  put(1, 8, 2, A2(6, 46));
  put(1, 9, 2, A2(6, 46));
  put(1, 11, 2, A2(6, 46));
  put(1, 12, 2, A2(6, 46));
  put(1, 8, 3, 137);

  put(1, 2, 2, 176); put(1, 3, 2, 177);
  put(1, 2, 3, 184); put(1, 3, 3, 185);
  put(1, 2, 4, 160); put(1, 5, 3, 162); put(1, 6, 4, 163);

  // 注意：A4 奇数行墙体使用 WALL_AUTOTILE_TABLE（有效 shape 范围 0..15）
  rect(0, 2, 7, 5, 8, A4(16, 0));
  rect(0, 2, 9, 5, 9, A4(24, 10));
  put(1, 3, 8, 68);
  put(1, 2, 9, 97);
  put(1, 4, 9, 102);
  put(1, 5, 9, 183);
  put(1, 2, 10, 181);

  rect(0, 14, 2, 17, 3, A4(19, 0));
  rect(0, 14, 4, 17, 4, A4(27, 10));
  put(1, 15, 4, 102);
  put(1, 14, 4, 98); put(1, 17, 4, 98);
  put(1, 16, 5, 139);
  put(1, 17, 6, 161); put(1, 14, 3, 65);

  put(1, 16, 9, 77);
  put(1, 16, 10, 147);
  put(1, 17, 10, 170);
  put(1, 17, 11, 141);

  put(1, 7, 7, 320);
  put(1, 7, 8, 328);
  put(1, 13, 7, 16); put(1, 13, 8, 24);

  for (const [fx, fy, fid] of [[3, 12, 160], [6, 12, 163], [14, 12, 162], [12, 4, 160], [6, 3, 155]]) {
    put(1, fx, fy, fid);
  }
  return data;
}

function buildForestMapData(w, h) {
  const data = new Array(w * h * 6).fill(0);
  const put = (z, x, y, id) => {
    if (x >= 0 && x < w && y >= 0 && y < h) data[(z * h + y) * w + x] = id;
  };
  const rect = (z, x0, y0, x1, y1, id) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(z, x, y, id);
  };

  rect(0, 0, 0, w - 1, h - 1, A2(0, 0));
  for (let x = 0; x < w; x++) {
    put(0, x, 0, A4(33, 0));
    put(0, x, 1, A4(41, 0));
    if (x !== 8) put(0, x, h - 1, A4(33, 0));
  }
  for (let y = 0; y < h; y++) {
    put(0, 0, y, A4(33, 0));
    put(0, w - 1, y, A4(33, 0));
  }

  rect(0, 7, 3, 9, 12, A2(1, 0));
  rect(0, 4, 5, 12, 9, A2(1, 0));
  rect(0, 6, 3, 10, 6, A2(2, 0));

  put(1, 7, 2, 259); put(1, 9, 2, 259);
  put(1, 7, 3, 267); put(1, 9, 3, 267);

  for (const [tx, ty, tid] of [
    [2, 3, 157], [3, 3, 158], [13, 3, 157], [14, 3, 158],
    [2, 6, 159], [2, 9, 157], [14, 7, 157], [14, 10, 159],
    [3, 10, 156], [13, 9, 164], [5, 3, 160], [11, 3, 162],
    [3, 7, 153], [13, 5, 153], [6, 10, 140], [10, 10, 140],
  ]) {
    put(1, tx, ty, tid);
  }
  return data;
}

async function main() {
  const [engineArg, customArtArg] = process.argv.slice(2);
  const engine = inspectSource(engineArg);
  if (!engine.ok) throw new Error(engine.error);

  const artRoot = customArtArg ? path.resolve(customArtArg) : path.join(EXAMPLE_DIR, 'img');
  const readArtPng = (...candidates) => {
    for (const rel of candidates) {
      const p = path.join(artRoot, rel);
      if (fs.existsSync(p)) return fs.readFileSync(p);
    }
    throw new Error('缺少外部绘制的示例美术文件：' + candidates.join(' 或 '));
  };
  const b64Png = (...candidates) => 'data:image/png;base64,' + readArtPng(...candidates).toString('base64');

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'dawn-village-build-'));
  const workDir = path.join(tmpRoot, 'game');
  const backupsDir = path.join(tmpRoot, 'backups');
  createGame(workDir, { title: '晨曦村勇者启程录', hero: '亚伦', engineDir: engine.dir, copyAssets: false });

  for (const file of [...required, ...OPTIONAL_RTP.filter(f => fs.existsSync(path.join(engine.dir, f)))]) {
    const dest = path.join(workDir, file);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(path.join(engine.dir, file), dest);
  }
  // 拷贝本示例自有原创合成无版权 BGM（晨曦村落.ogg、试炼林地.ogg）
  fs.cpSync(path.join(EXAMPLE_DIR, 'audio'), path.join(workDir, 'audio'), { recursive: true });

  const studio = createStudio({ gameDir: workDir, backupsDir, checkHost: false });
  const server = http.createServer((req, res) => studio.handle(req, res));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));

  try {
    const base = `http://127.0.0.1:${server.address().port}/api/studio/`;
    const projRes = await (await fetch(base + 'project')).json();
    const headers = { 'x-studio-project': projRes.projectKey };

    const get = async p => {
      const r = await fetch(base + p, { headers });
      const d = await r.json();
      if (!r.ok) throw new Error(`GET ${p} failed (${r.status}): ${JSON.stringify(d)}`);
      return d;
    };
    const post = async (p, body) => {
      const r = await fetch(base + p, {
        method: 'POST',
        headers: { ...headers, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(`POST ${p} failed (${r.status}): ${JSON.stringify(d)}`);
      return d;
    };
    let stageId = '';
    const stageAsset = async (virtualRelPath, buf) => {
      const q = stageId
        ? `upload/assets?id=${stageId}&name=${encodeURIComponent(virtualRelPath)}`
        : `upload/assets?name=${encodeURIComponent(virtualRelPath)}`;
      const r = await fetch(base + q, {
        method: 'POST',
        headers: { ...headers, 'content-type': 'application/octet-stream' },
        body: buf,
      });
      const staged = await r.json();
      if (!r.ok) throw new Error(`upload/assets ${virtualRelPath} failed: ${JSON.stringify(staged)}`);
      stageId = staged.id;
    };

    // 1. 通过正式素材接口 (upload/assets -> assets/staging -> assets/commit) 导入外部绘制的宝箱、明雷怪、敌人立绘与对话立绘
    await stageAsset('img/characters/!$传家宝箱.png', readArtPng('!$传家宝箱.png', 'characters/!$传家宝箱.png'));
    await stageAsset('img/characters/$翠林史莱姆.png', readArtPng('$翠林史莱姆.png', 'characters/$翠林史莱姆.png'));
    await stageAsset('img/characters/$哥布林头目.png', readArtPng('$哥布林头目.png', 'characters/$哥布林头目.png'));

    // 正视 (img/enemies) 与侧视 (img/sv_enemies) 同步入库（详见 TOOL_GAPS.md 目录割裂说明）
    for (const sub of ['img/enemies', 'img/sv_enemies']) {
      await stageAsset(`${sub}/翠林史莱姆.png`, readArtPng('翠林史莱姆.png', 'enemies/翠林史莱姆.png'));
      await stageAsset(`${sub}/荒原哥布林头目.png`, readArtPng('荒原哥布林头目.png', 'enemies/荒原哥布林头目.png'));
    }

    await stageAsset('img/pictures/立绘/勇者_坚定.png', readArtPng('busts/勇者_坚定.png', 'pictures/立绘/勇者_坚定.png'));
    await stageAsset('img/pictures/立绘/艾琳_微笑.png', readArtPng('busts/艾琳_微笑.png', 'pictures/立绘/艾琳_微笑.png'));
    await stageAsset('img/pictures/立绘/村长_慈祥.png', readArtPng('busts/村长_慈祥.png', 'pictures/立绘/村长_慈祥.png'));

    const stagedView = await get(`assets/staging?id=${stageId}`);
    await post('assets/commit', {
      id: stageId,
      files: stagedView.files.map(f => ({ path: f.path, sub: f.sub, name: f.name, conflict: 'overwrite' })),
    });

    // 2. 纯通过 doll/save + actor/update + actor/create 配置勇者与队友艾琳的 9×6 侧视战斗图（含主角受击动作！）
    // =========================================================================
    
    const heroDoll = await post('doll/save', {
      name: '勇者亚伦',
      walk: b64Png('勇者亚伦.png', `characters/$勇者亚伦.png`, 'characters/勇者亚伦.png'),
      attack: b64Png('勇者亚伦_攻击.png', `characters/$勇者亚伦_攻击.png`, 'characters/勇者亚伦_攻击.png'),
      battle: b64Png('勇者亚伦_战斗.png', 'sv_actors/勇者亚伦.png', 'sv_actors/勇者亚伦_战斗.png'),
    });
    const eileenDoll = await post('doll/save', {
      name: '游侠艾琳',
      walk: b64Png('游侠艾琳.png', `characters/$游侠艾琳.png`, 'characters/游侠艾琳.png'),
      attack: b64Png('游侠艾琳_攻击.png', `characters/$游侠艾琳_攻击.png`, 'characters/游侠艾琳_攻击.png'),
      battle: b64Png('游侠艾琳_战斗.png', 'sv_actors/游侠艾琳.png', 'sv_actors/游侠艾琳_战斗.png'),
    });

    await post('actor/update', {
      id: 1,
      name: '亚伦',
      nickname: '晨曦勇者',
      profile: '立志守护晨曦村、踏上旅途的年轻剑士。',
      characterName: heroDoll.walk,
      characterIndex: 0,
      battlerName: heroDoll.battle,
      enableSideView: true, // 开启侧视战斗以展示主角受击动作与挥剑动作！
    });

    const actorEileen = await post('actor/create', {
      name: '艾琳',
      nickname: '森之游侠',
      profile: '擅长远距离精准射击与林地侦察的见习游侠。',
      characterName: eileenDoll.walk,
      characterIndex: 0,
      battlerName: eileenDoll.battle,
      enableSideView: true,
    });
    assert.equal(actorEileen.id, 2);

    // 同步开启主角分层动态立绘的「受击 (hit)」表情与状态联动（地图+战斗中扣血均自动播放受击状态！）
    const demoRig = await post('layered-portrait/demo', { actor: 1 });
    // Add a vivid "受击" face expression using the built-in injured body/eyes!
    await post('layered-portrait', {
      actor: 1,
      layout: {
        ...demoRig.layout,
        name: '',
        programs: {
          hit: { source: '#身体 受伤\n#等待 0.5\n#身体 默认' },
        },
      },
    });
    await post('plugin/animated-portrait', {
      enabled: true,
      mode: 'layered',
      layeredActor: 1,
      layeredFaces: { idle: '默认', walk: '默认', attack: '笑', hit: '默认' },
      position: 'bottom',
      width: 18,
      scale: 40,
      fade: { in: 0.25, out: 0.25 },
    });

    // =========================================================================
    // 3. 配置物品、武器、防具 (inventory/save) 与带高清立绘 + 战后随机道具掉落的敌人 (enemy/save)
    // =========================================================================
    const itHerb = await post('inventory/save', {
      kind: 'item', id: 0, name: '疗伤草药', price: 25, iconIndex: 176,
      description: '晨曦村采集的清香草药，恢复单名角色 80 点生命值。',
      itypeId: 1, scope: 7, occasion: 0, consumable: true, effects: { hp: 80 },
    });
    const itRation = await post('inventory/save', {
      kind: 'item', id: 0, name: '远行干粮', price: 50, iconIndex: 266,
      description: '出村远征必备的行军口粮包（杂货铺限购 1 份）。',
      itypeId: 1, scope: 0, occasion: 3, consumable: false,
    });
    const itBadge = await post('inventory/save', {
      kind: 'item', id: 0, name: '勇者徽章', price: 0, iconIndex: 87,
      description: '村内传家宝箱中珍藏的勇者启程纹章。',
      itypeId: 2, scope: 0, occasion: 3, consumable: false,
    });
    const itDew = await post('inventory/save', {
      kind: 'item', id: 0, name: '史莱姆凝露', price: 40, iconIndex: 178,
      description: '击败翠林史莱姆掉落的魔力凝露，恢复 45 HP 与 15 MP。',
      itypeId: 1, scope: 7, occasion: 0, consumable: true, effects: { hp: 45, mp: 15 },
    });
    const itClover = await post('inventory/save', {
      kind: 'item', id: 0, name: '幸运四叶草', price: 90, iconIndex: 182,
      description: '战斗胜利后随机概率额外掉落的稀有四叶草。',
      itypeId: 1, scope: 0, occasion: 3, consumable: false,
    });
    const itBossProof = await post('inventory/save', {
      kind: 'item', id: 0, name: '魔物讨伐证', price: 120, iconIndex: 83,
      description: '击败试炼林地荒原哥布林头目的荣耀战利品。',
      itypeId: 2, scope: 0, occasion: 3, consumable: false,
    });

    const wpSword = await post('inventory/save', {
      kind: 'weapon', id: 0, name: '精钢长剑', price: 100, iconIndex: 97,
      description: '传家宝箱中的锋利长剑，攻击 +12、敏捷 +2。',
      type: 1, params: [0, 0, 12, 0, 0, 0, 2, 0],
    });
    const wpBow = await post('inventory/save', {
      kind: 'weapon', id: 0, name: '精铁猎弓', price: 60, iconIndex: 102,
      description: '轻巧强劲的猎弓，攻击 +9、敏捷 +4。',
      type: 1, params: [0, 0, 9, 0, 0, 0, 4, 0],
    });
    const arArmor = await post('inventory/save', {
      kind: 'armor', id: 0, name: '旅人皮甲', price: 45, iconIndex: 135,
      description: '坚韧轻便的护甲，防御 +8、魔防 +4。',
      type: 1, slot: 4, params: [0, 0, 0, 8, 0, 4, 0, 0],
    });
    assert(wpSword.id && wpBow.id && arArmor.id);

    // Enemy 1: 翠林史莱姆 (敏捷 16 先手攻击一次展示主角受击动作，血量 48 一回合即可击败，3栏随机战利品掉落！)
    const enSlime = await post('enemy/save', {
      id: 0,
      name: '翠林史莱姆',
      note: '栖息在晨曦村外林地的魔力史莱姆。',
      battlerName: '翠林史莱姆',
      battlerHue: 0,
      exp: 20,
      gold: 35,
      skill: 1,
      params: [55, 0, 17, 4, 4, 4, 25, 5],
      drops: [
        { kind: 1, dataId: itDew.id, denominator: 1 },     // 100% 掉落 史莱姆凝露
        { kind: 1, dataId: itHerb.id, denominator: 2 },    // 50% 随机掉落 疗伤草药
        { kind: 1, dataId: itClover.id, denominator: 3 },  // 33% 随机掉落 幸运四叶草
      ],
    });

    // Enemy 2: 荒原哥布林头目 (敏捷 18 稳定先手重击触发主角受击动作，血量 88 双人集火 2 回合击败，随机战利品掉落！)
    const enGoblin = await post('enemy/save', {
      id: 0,
      name: '荒原哥布林头目',
      note: '盘踞在试炼林地北侧古碑前的魔物头目。',
      battlerName: '荒原哥布林头目',
      battlerHue: 0,
      exp: 60,
      gold: 120,
      skill: 1,
      params: [185, 0, 19, 6, 6, 6, 30, 8],
      drops: [
        { kind: 1, dataId: itBossProof.id, denominator: 1 }, // 必掉 魔物讨伐证
        { kind: 1, dataId: itHerb.id, denominator: 2 },      // 50% 随机掉落 疗伤草药
        { kind: 1, dataId: itClover.id, denominator: 2 },    // 50% 随机掉落 幸运四叶草
      ],
    });

    // =========================================================================
    // 4. 配置室外图块集与两张地图：Map 1「晨曦新手村」(20x15) + Map 2「晨曦村外·试炼林地」(17x13)
    // =========================================================================
    await post('tileset/save', {
      id: 1,
      name: '晨曦村与林地室外',
      mode: 1,
      names: ['Outside_A1', 'Outside_A2', '', 'Outside_A4', '', 'Outside_B', 'Outside_C', '', ''],
      flags: buildTilesetFlags(),
    });

    await post('map/update', {
      map: 1,
      name: '晨曦新手村',
      displayName: '晨曦新手村',
      width: 20,
      height: 15,
      tilesetId: 1,
      autoplayBgm: true,
      bgmName: '晨曦村落',
    });
    const m1Tiles = await get('maptiles?id=1');
    await post('map/tiles', {
      map: 1,
      hash: m1Tiles.hash,
      data: buildVillageMapData(20, 15),
    });

    const map2 = await post('map/create', {
      name: '晨曦村外·试炼林地',
      displayName: '晨曦村外·试炼林地',
      parentId: 1,
      width: 17,
      height: 13,
      tilesetId: 1,
    });
    assert.equal(map2.id, 2);
    await post('map/update', {
      map: 2,
      name: '晨曦村外·试炼林地',
      displayName: '晨曦村外·试炼林地',
      width: 17,
      height: 13,
      tilesetId: 1,
      autoplayBgm: true,
      bgmName: '试炼林地',
    });
    const m2Tiles = await get('maptiles?id=2');
    await post('map/tiles', {
      map: 2,
      hash: m2Tiles.hash,
      data: buildForestMapData(17, 13),
    });

    // 系统设置：开启 followers: true（队友入队后在地图上实时跟随勇者！）与系统音效
    await post('system/update', {
      title: '晨曦村勇者启程录',
      currency: 'G',
      start: { map: 1, x: 10, y: 11 },
      party: [1],
      followers: true,
      titleBgm: '晨曦村落',
      drawTitle: true,
    });

    // =========================================================================
    // 5. 开关、变量、任务与「结算组：核验出发准备」
    // =========================================================================
    const swChest = await post('name', { kind: 'switch', id: 1, name: '已开宝箱' });
    const swAlly = await post('name', { kind: 'switch', id: 2, name: '队友已入队' });
    const swShop = await post('name', { kind: 'switch', id: 3, name: '补给已买齐' });
    const swReady = await post('name', { kind: 'switch', id: 4, name: '出发准备就绪' });
    const swAdventureDone = await post('name', { kind: 'switch', id: 5, name: '试炼通关启程' });
    await post('name', { kind: 'var', id: 1, name: '勇者登记名' });

    await post('quest/save', {
      name: '启程三准备',
      description: '出村前开启传家宝箱、招募游侠艾琳并去杂货铺购置远行干粮。',
      steps: ['在村内集齐宝箱、队友与远行干粮后前往北门出发'],
    });

    await post('settlement/save', {
      name: '核验出发准备',
      text: [
        '#如果 开关 已开宝箱 开 并且 开关 队友已入队 开 并且 开关 补给已买齐 开',
        '  #开关 出发准备就绪 开',
        '#条件结束',
      ].join('\n'),
    });

    // =========================================================================
    // 6. 游戏开场 (opening/save)：#弹窗 自定义勇者起名 + 初始盘缠 + 村长指引
    // =========================================================================
    const op0 = await get('opening');
    await post('opening/save', {
      revision: op0.revision,
      enabled: true,
      stage: { map: 1, x: 10, y: 11, dir: 8 },
      handoff: { map: 1, x: 10, y: 11, dir: 8 },
      pages: [
        {
          id: 1,
          title: '勇者起名与行前嘱托',
          text: [
            '#弹窗 请输入勇者名称 | 默认 亚伦',
            '@请输入名称',
            '#变量 勇者登记名 = @请输入名称',
            '#改名 主角=@请输入名称',
            '#金币 +120',
            '#任务 启程三准备 接取',
            '#立绘 村长 慈祥 右',
            '村长：早安，年轻的勇者！村外试炼林地最近魔物四起。',
            '村长：在穿过北门出发冒险前，请先在村里办妥三项准备——',
            '村长：① 左上方古树下开启【传家宝箱】；② 右上方水井旁找游侠【艾琳】组队；③ 左下方【杂货铺】购买一份远行干粮（给你 120G 盘缠）！',
            '#退场',
          ].join('\n'),
        },
      ],
    });

    // =========================================================================
    // 7. Map 1「晨曦新手村」事件摆放：双向出入口、宝箱、队友、商店、固定与随机移动NPC、北门守卫
    // =========================================================================
    // 7.1 双向地图出入口 (map/door): 新手村北门 (10,1) <-> 试炼林地南口 (8,12)
    await post('map/door', {
      map: 1, x: 10, y: 1,
      to: { map: 2, x: 8, y: 12 },
      arrive: { x: 8, y: 11, d: 8 },
      back: true,
      backArrive: { x: 10, y: 2, d: 2 },
      se: 'Door2',
      name: '出村前往试炼林地',
    });

    // 7.2 传家宝箱 (4, 4) —— 四态开合宝箱交互
    const evChest = await post('event/create', {
      map: 1, x: 4, y: 4, name: '传家宝箱',
      image: { characterName: '!$传家宝箱', direction: 2, pattern: 1 },
      directionFix: true,
    });
    await post('page/settings', {
      map: 1, ev: evChest.id, page: 0,
      priorityType: 1, trigger: 0, directionFix: true,
      image: { characterName: '!$传家宝箱', direction: 2, pattern: 1 },
    });
    await post('text', {
      at: { type: 'map', map: 1, ev: evChest.id, page: 0 },
      text: [
        '#音效 Door2 90',
        '#金币 +150',
        '#武器 精钢长剑 +1',
        '#物品 勇者徽章 +1',
        '开启了古树下的传家宝箱！获得【150G】、【精钢长剑】与【勇者徽章】！',
        '#开关 已开宝箱 开',
        '#结算 核验出发准备',
        '#独立开关 A 开',
      ].join('\n'),
    });
    await post('mark/set', { at: { type: 'map', map: 1, ev: evChest.id, page: 0 }, mark: '★传家宝箱' });

    await post('page/add', { map: 1, ev: evChest.id });
    await post('page/settings', {
      map: 1, ev: evChest.id, page: 1,
      priorityType: 1, trigger: 0, directionFix: true,
      image: { characterName: '!$传家宝箱', direction: 8, pattern: 1 },
      conditions: { selfSwitchValid: true, selfSwitchCh: 'A' },
    });
    await post('text', {
      at: { type: 'map', map: 1, ev: evChest.id, page: 1 },
      text: '【传家宝箱】里面的勇者徽章与精钢长剑已经收入行囊了。',
    });
    await post('mark/set', { at: { type: 'map', map: 1, ev: evChest.id, page: 1 }, mark: '✓已开箱' });

    // 7.3 找队友组队：森之游侠艾琳 (15, 5)
    const evAlly = await post('event/create', {
      map: 1, x: 15, y: 5, name: '游侠艾琳',
      image: { characterName: eileenDoll.walk, direction: 2, pattern: 1 },
    });
    await post('text', {
      at: { type: 'map', map: 1, ev: evAlly.id, page: 0 },
      text: [
        '#立绘 艾琳 微笑 右',
        '艾琳：我正在检查弓弦准备去林地巡逻！一个人闯试炼林地太危险了，要组队同行吗？',
        '#选项 邀请艾琳加入队伍 | 稍后再来',
        '#1 #音效 Door2 85',
        '#1 艾琳：一言为定！我的箭矢会替你掩护后方，带上这两株草药出发吧！',
        '#1 #队伍 艾琳 加入',
        '#1 #物品 疗伤草药 +2',
        '#1 【森之游侠·艾琳】正式入队跟随！（获得：疗伤草药 ×2）',
        '#1 #开关 队友已入队 开',
        '#1 #结算 核验出发准备',
        '#1 #独立开关 A 开',
        '#2 艾琳：好，等你整理好装备随时来水井边喊我！',
        '#退场',
      ].join('\n'),
    });
    await post('mark/set', { at: { type: 'map', map: 1, ev: evAlly.id, page: 0 }, mark: '★招募队友' });

    await post('page/add', { map: 1, ev: evAlly.id }); // Page 1: 入队后原地NPC隐藏，变为地图跟随队员！
    await post('page/settings', {
      map: 1, ev: evAlly.id, page: 1,
      priorityType: 0, trigger: 0,
      image: { characterName: '', characterIndex: 0, direction: 2, pattern: 1 },
      conditions: { selfSwitchValid: true, selfSwitchCh: 'A' },
    });

    // 7.4 去商店买道具：杂货铺掌柜 (4, 10) + 购买感知并行监听器 (0, 0)
    const evShop = await post('event/create', {
      map: 1, x: 4, y: 10, name: '杂货铺掌柜',
      image: { characterName: 'People1', characterIndex: 5, direction: 2, pattern: 1 },
    });
    await post('text', {
      at: { type: 'map', map: 1, ev: evShop.id, page: 0 },
      text: [
        '杂货铺掌柜：欢迎光临晨曦杂货铺！出村远征请务必买上一份【远行干粮】（50G，限购 1 份），草药与武器防具也可按需挑选！',
        '#商店',
        '#物品 远行干粮',
        '#金币 50G',
        '#限购 1',
        '#物品 疗伤草药',
        '#金币 25G',
        '#武器 精铁猎弓',
        '#金币 60G',
        '#防具 旅人皮甲',
        '#金币 45G',
        '#商店结束',
        '杂货铺掌柜：多谢惠顾！买齐补给后就能去北门找卫兵放行啦！',
      ].join('\n'),
    });
    await post('mark/set', { at: { type: 'map', map: 1, ev: evShop.id, page: 0 }, mark: '★补给商店' });

    // 商店购买感知器 (0, 0)：利用事件页原生「持有物品 (itemValid)」条件，一旦买下远行干粮立刻自动执行结算组！
    const evShopWatch = await post('event/create', { map: 1, x: 0, y: 0, name: '补给购齐感知' });
    await post('page/settings', {
      map: 1, ev: evShopWatch.id, page: 0,
      priorityType: 0, trigger: 4, // 并行处理
      conditions: { itemValid: true, itemId: itRation.id },
    });
    await post('text', {
      at: { type: 'map', map: 1, ev: evShopWatch.id, page: 0 },
      text: [
        '#开关 补给已买齐 开',
        '#结算 核验出发准备',
        '#飘字 主角：✓ 远行干粮已备妥！',
        '#独立开关 A 开',
      ].join('\n'),
    });
    await post('page/add', { map: 1, ev: evShopWatch.id });
    await post('page/settings', {
      map: 1, ev: evShopWatch.id, page: 1,
      priorityType: 0, trigger: 0,
      conditions: { selfSwitchValid: true, selfSwitchCh: 'A' },
    });

    // 7.5 固定对话 NPC：老村长 (10, 8)
    const evChief = await post('event/create', {
      map: 1, x: 10, y: 8, name: '老村长',
      image: { characterName: 'People1', characterIndex: 6, direction: 2, pattern: 1 },
    });
    await post('text', {
      at: { type: 'map', map: 1, ev: evChief.id, page: 0 },
      text: [
        '#立绘 村长 慈祥 右',
        '村长：记住行前三件事：左上古树开【传家宝箱】、右上水井招【游侠艾琳】、左下杂货铺买【远行干粮】。三样齐了北门卫兵就会放行！',
        '#退场',
      ].join('\n'),
    });
    await post('mark/set', { at: { type: 'map', map: 1, ev: evChief.id, page: 0 }, mark: '村长' });

    await post('page/add', { map: 1, ev: evChief.id });
    await post('page/settings', {
      map: 1, ev: evChief.id, page: 1,
      priorityType: 1, trigger: 0,
      image: { characterName: 'People1', characterIndex: 6, direction: 2, pattern: 1 },
      conditions: { switch1Valid: true, switch1Id: swReady.id },
    });
    await post('text', {
      at: { type: 'map', map: 1, ev: evChief.id, page: 1 },
      text: [
        '#立绘 村长 慈祥 右',
        '村长：宝箱、同伴与干粮都齐备了！快从正北方的村口出发前往【试炼林地】吧！',
        '#退场',
      ].join('\n'),
    });
    await post('mark/set', { at: { type: 'map', map: 1, ev: evChief.id, page: 1 }, mark: '✓可出村' });

    // 7.6 单事件随机移动 NPC：巡逻铁匠 (14, 10) —— moveType: 1 (随机移动)
    const evSmith = await post('event/create', {
      map: 1, x: 14, y: 10, name: '巡逻铁匠',
      image: { characterName: 'Actor1', characterIndex: 4, direction: 2, pattern: 1 },
      moveType: 1, moveSpeed: 3, moveFrequency: 3,
    });
    await post('page/settings', {
      map: 1, ev: evSmith.id, page: 0,
      priorityType: 1, trigger: 0,
      moveType: 1, moveSpeed: 3, moveFrequency: 3, walkAnime: true,
    });
    await post('text', {
      at: { type: 'map', map: 1, ev: evSmith.id, page: 0 },
      text: '巡逻铁匠：哈哈，我在村里溜达巡查！拿到精钢长剑或猎弓后，记得打开菜单给你们俩装备上，打林地魔物会轻松不少！',
    });
    await post('mark/set', { at: { type: 'map', map: 1, ev: evSmith.id, page: 0 }, mark: '铁匠(随机走动)' });

    // 7.7 北门卫兵拦路与放行系统：(10, 2) 挡门校验页 + (9, 3) 放行祝贺卫兵
    const evGateBlock = await post('event/create', {
      map: 1, x: 10, y: 2, name: '北门守卫',
      image: { characterName: 'People1', characterIndex: 7, direction: 2, pattern: 1 },
    });
    await post('text', {
      at: { type: 'map', map: 1, ev: evGateBlock.id, page: 0 },
      text: [
        '#结算 核验出发准备',
        '#如果 开关 出发准备就绪 开',
        '北门守卫：勇者徽章、同伴艾琳与远行干粮全部核验无误！北门已为你敞开，请进！',
        '#任务 启程三准备 完成',
        '#否则',
        '北门守卫：站住！村外试炼林地魔物横行，请先集齐三项准备再出村：',
        '#如果 开关 已开宝箱 关',
        '北门守卫：· 尚未开启左上古树下的【传家宝箱】',
        '#结束',
        '#如果 开关 队友已入队 关',
        '北门守卫：· 尚未邀请右上水井旁的【游侠艾琳】组队',
        '#结束',
        '#如果 开关 补给已买齐 关',
        '北门守卫：· 尚未在左下杂货铺购买【远行干粮】',
        '#结束',
        '#结束',
      ].join('\n'),
    });
    await post('mark/set', { at: { type: 'map', map: 1, ev: evGateBlock.id, page: 0 }, mark: '！北门核验' });

    // Page 2: 当「出发准备就绪」为开时，(10, 2) 通道完全清空放行（让开至门侧）！
    await post('page/add', { map: 1, ev: evGateBlock.id });
    await post('page/settings', {
      map: 1, ev: evGateBlock.id, page: 1,
      priorityType: 0, trigger: 0, through: true,
      image: { characterName: '', characterIndex: 0, direction: 2, pattern: 1 },
      conditions: { switch1Valid: true, switch1Id: swReady.id },
    });

    const evGateSide = await post('event/create', { map: 1, x: 9, y: 3, name: '北门守卫·放行' });
    await post('page/settings', { map: 1, ev: evGateSide.id, page: 0, priorityType: 0, trigger: 0 });
    await post('page/add', { map: 1, ev: evGateSide.id });
    await post('page/settings', {
      map: 1, ev: evGateSide.id, page: 1,
      priorityType: 1, trigger: 0,
      image: { characterName: 'People1', characterIndex: 7, direction: 6, pattern: 1 },
      conditions: { switch1Valid: true, switch1Id: swReady.id },
    });
    await post('text', {
      at: { type: 'map', map: 1, ev: evGateSide.id, page: 1 },
      text: '北门守卫：北门已经敞开！踏上正北格即可进入【试炼林地】（林地内有随机暗雷遇敌与游荡魔物，击败后随机掉落战利品）！',
    });
    await post('mark/set', { at: { type: 'map', map: 1, ev: evGateSide.id, page: 1 }, mark: '✓北门已开' });

    // 7.8 使用工具内置 map/crowd 一键在广场空地投放 3 名随机走动 + 头顶冒 #飘字 闲聊的村民！
    await post('map/crowd', {
      map: 1,
      count: 3,
      name: '村民',
      area: { x: 6, y: 7, w: 8, h: 6 },
      moveType: 1,
      moveSpeed: 3,
      moveFrequency: 2,
      through: true,
      sprites: [
        { characterName: 'People1', characterIndex: 0 },
        { characterName: 'People1', characterIndex: 1 },
        { characterName: 'People1', characterIndex: 2 },
      ],
      lines: [
        '村民：听说古树下的传家宝箱里藏着一把精钢长剑呢！',
        '村民：林地里的史莱姆打赢后会随机掉凝露、草药甚至稀有的幸运四叶草！',
        '村民：杂货铺的远行干粮每人限购一份，出远门可少不了它。',
      ],
      chatter: [
        '今天天气真好呀！',
        '出村一定要先找同伴组队！',
        '听说北边林地有哥布林头目出没……',
      ],
    });

    // =========================================================================
    // 8. Map 2「晨曦村外·试炼林地」：暗雷随机遇敌 + 明雷随机游荡追击怪 + 遇敌开关路牌 + 头目战 + 启程碑
    // =========================================================================
    // 8.1 开启地图暗雷随机战斗 (random: true, 平均每 6 步随机遇敌「翠林史莱姆」) + 明雷追击配置
    await post('map/enemies/save', {
      map: 2,
      random: true,
      visible: true,
      chase: true,
      range: 4,
      step: 6,
      minSteps: 2,
      switchId: 0,
      switchOn: true,
      encounters: [
        { troopId: enSlime.troop, weight: 10, regionSet: [] },
      ],
    });

    // 8.2 使用工具内置 map/enemies/place 摆放 1 只明雷随机移动 + 靠近追击的游荡翠林史莱姆！
    await post('map/enemies/place', {
      map: 2,
      x: 5,
      y: 7,
      troop: enSlime.troop,
      image: { characterName: '$翠林史莱姆', characterIndex: 0, direction: 2, pattern: 1 },
      permanent: false,
      enableVisible: true,
    });

    // 8.3 林地入口补给与遇敌控制路牌 (9, 10) —— 演示 #恢复 全队、#免遇敌 与 #遇敌 开/关
    const evSign = await post('event/create', {
      map: 2, x: 9, y: 10, name: '试炼林地路牌',
      image: { tileId: 137 },
    });
    await post('text', {
      at: { type: 'map', map: 2, ev: evSign.id, page: 0 },
      text: [
        '【试炼林地路牌】林地内已开启「随机暗雷遇敌（约6步）」与「明雷游荡史莱姆」，战胜随机掉落凝露/草药/四叶草！',
        '#选项 全队恢复状态 | 开启20步免暗雷保护 | 恢复正常随机遇敌',
        '#1 #恢复 全队',
        '#1 全队生命与魔力已完全恢复！',
        '#2 #免遇敌 20',
        '#2 已获得 20 步免暗雷保护（仍可主动接触游荡怪或挑战北方头目）！',
        '#3 #遇敌 开',
        '#3 #免遇敌 0',
        '#3 已恢复正常随机暗雷遇敌！',
      ].join('\n'),
    });
    await post('mark/set', { at: { type: 'map', map: 2, ev: evSign.id, page: 0 }, mark: '★补给/遇敌开关' });

    // 8.4 试炼守门 Boss：荒原哥布林头目 (8, 4)
    // 使用工具内置 map/enemies/place (permanent: true 击败后永久消失，自带 code 301 + 601 胜利独立开关 A 分支)
    // 并配合 page/settings (moveType: 0 固定守门) 与 mark/set 头顶标识，加上 (7, 5) 战前警告木牌！
    const evBoss = await post('map/enemies/place', {
      map: 2,
      x: 8,
      y: 4,
      troop: enGoblin.troop,
      image: { characterName: '$哥布林头目', characterIndex: 0, direction: 2, pattern: 1 },
      permanent: true,
      enableVisible: true,
    });
    await post('page/settings', {
      map: 2,
      ev: evBoss.id,
      page: 0,
      moveType: 0,
      priorityType: 1,
      trigger: 2, // 事件接触/面向调查均可触发守门头目战
      image: { characterName: '$哥布林头目', characterIndex: 0, direction: 2, pattern: 1 },
    });
    await post('mark/set', {
      at: { type: 'map', map: 2, ev: evBoss.id, page: 0 },
      mark: '★哥布林头目',
    });

    // 战前警告牌 (6, 5)：提示头目战与装备穿戴
    const evBossWarn = await post('event/create', {
      map: 2, x: 6, y: 5, name: '头目警戒牌',
      image: { tileId: 137 },
    });
    await post('text', {
      at: { type: 'map', map: 2, ev: evBossWarn.id, page: 0 },
      text: [
        '【头目警戒】前方古碑处盘踞着【荒原哥布林头目】！',
        '建议先在菜单中为勇者装备【精钢长剑/旅人皮甲】、为艾琳装备【精铁猎弓】，触碰或调查头目即可开战！',
      ].join('\n'),
    });
    await post('mark/set', { at: { type: 'map', map: 2, ev: evBossWarn.id, page: 0 }, mark: '！头目警戒' });

    // 8.5 北侧远征启程石碑 (8, 2) —— 检视讨伐证，完成新手村出发冒险闭环！
    const evMonument = await post('event/create', {
      map: 2, x: 8, y: 2, name: '远征启程古碑',
      image: { tileId: 288 },
    });
    await post('text', {
      at: { type: 'map', map: 2, ev: evMonument.id, page: 0 },
      text: '【远征启程古碑】前路被荒原哥布林头目盘踞，需先将其击败夺回【魔物讨伐证】方可正式踏上王都远征路。',
    });
    await post('mark/set', { at: { type: 'map', map: 2, ev: evMonument.id, page: 0 }, mark: '远征古碑' });

    await post('page/add', { map: 2, ev: evMonument.id });
    await post('page/settings', {
      map: 2, ev: evMonument.id, page: 1,
      priorityType: 1, trigger: 0,
      image: { tileId: 288 },
      conditions: { itemValid: true, itemId: itBossProof.id },
    });
    await post('text', {
      at: { type: 'map', map: 2, ev: evMonument.id, page: 1 },
      text: [
        '#音效 Thunder9 70',
        '#恢复 全队',
        '#立绘 勇者 坚定 左',
        '亚伦：宝箱剑徽、补给干粮、游侠同伴，再加上刚刚讨伐哥布林头目赢下的【魔物讨伐证】——',
        '#立绘 艾琳 微笑 右',
        '艾琳：新手村的试炼圆满通过啦！前面就是通往王都大陆的辽阔原野，我们正式出发冒险吧！',
        '#退场',
        '#字幕 恭喜通关《晨曦村勇者启程录》｜全部新手村收集、组队、商店与战斗试炼已完成！',
        '#开关 试炼通关启程 开',
      ].join('\n'),
    });
    await post('mark/set', { at: { type: 'map', map: 2, ev: evMonument.id, page: 1 }, mark: '★踏上远征！' });

    // 9. 全工程体检 0 错误 + 零 355 脚本 + 全剧情事件无损可编辑校验
    const checkRes = await get('check');
    const errs = (checkRes.problems || []).filter(p => p.severity === 'error' || p.kind === 'error');
    assert.equal(checkRes.count || errs.length, 0, '工程体检发现问题: ' + JSON.stringify(checkRes));

    for (const mId of [1, 2]) {
      const mDoc = JSON.parse(fs.readFileSync(path.join(workDir, `data/Map00${mId}.json`), 'utf8'));
      for (const ev of mDoc.events.filter(Boolean)) {
        for (const [pi, pg] of ev.pages.entries()) {
          assert(!pg.list.some(c => c.code === 355 && !/rpgStudio/i.test(String(c.parameters?.[0] || ''))), `地图 ${mId} 事件 ${ev.id} 含非工具生成的 355 脚本`);
        }
        if (String(ev.note || '').includes('<RpgStudioMapEnemy:')) continue;
        const evView = await get(`event?map=${mId}&ev=${ev.id}`);
        for (const [pi, pg] of evView.pages.entries()) {
          assert(pg.script.editable, `地图 ${mId} 事件 ${ev.id} (${ev.name}) 第 ${pi + 1} 页不可无损编辑: ${pg.script.reason}`);
        }
      }
    }

    // 10. 仅将非 RTP 的原创自定义图像与 data/*.json 同步回 examples/dawn-village/
    const syncCustomSubdirs = [
      ['characters', [`${heroDoll.walk}.png`, `${heroDoll.attack}.png`, `${eileenDoll.walk}.png`, `${eileenDoll.attack}.png`, '!$传家宝箱.png', '$翠林史莱姆.png', '$哥布林头目.png']],
      ['sv_actors', [`${heroDoll.battle}.png`, `${eileenDoll.battle}.png`]],
      ['enemies', ['翠林史莱姆.png', '荒原哥布林头目.png']],
      ['sv_enemies', ['翠林史莱姆.png', '荒原哥布林头目.png']],
      ['pictures/立绘', ['勇者_坚定.png', '艾琳_微笑.png', '村长_慈祥.png']],
    ];
    fs.rmSync(path.join(EXAMPLE_DIR, 'img'), { recursive: true, force: true });
    for (const [sub, files] of syncCustomSubdirs) {
      const dstDir = path.join(EXAMPLE_DIR, 'img', sub);
      fs.mkdirSync(dstDir, { recursive: true });
      for (const f of files) {
        fs.copyFileSync(path.join(workDir, 'img', sub, f), path.join(dstDir, f));
      }
    }
    fs.cpSync(
      path.join(workDir, 'img', Layered.partSub),
      path.join(EXAMPLE_DIR, 'img', Layered.partSub),
      { recursive: true }
    );

    fs.mkdirSync(path.join(EXAMPLE_DIR, 'data'), { recursive: true });
    for (const file of fs.readdirSync(path.join(workDir, 'data')).filter(f => f.endsWith('.json'))) {
      fs.copyFileSync(path.join(workDir, 'data', file), path.join(EXAMPLE_DIR, 'data', file));
    }

    console.log('✓ 已纯通过 rpgStudio API 全量构建《晨曦村勇者启程录》（体检 0 错误，0 条手写 355 指令，零捆绑 RTP 文件）');
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
